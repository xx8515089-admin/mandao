import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkoutRequests, pendingOrderKey, pendingOrderFromStorage, type ActiveCheckouts, type CheckoutAttempt } from '../app/utils/checkoutAttempt.ts'

const snapshot: CheckoutAttempt = {
  id: 'attempt-1', userId: '91', kind: 'member', productId: 7, payName: 'Card',
  returnTo: '/read/10/1', chapter: { comicId: '10', chapterId: '102', position: 2 },
}
function memoryStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value) },
    removeItem: (key: string) => { items.delete(key) },
  }
}

test('a new checkout preserves the legacy order and stores its own callback record', () => {
  for (const old of ['{"orderId":"old-order","userId":"91"}', '{}', '{']) {
    const storage = memoryStorage()
    storage.setItem(pendingOrderKey('91'), old)
    storage.setItem('mando-checkout-attempt-v1:91', '{"state":"uncertain"}')
    const requests = checkoutRequests({}, storage)
    const attempt = requests.begin(snapshot)
    assert.equal(storage.getItem(pendingOrderKey('91')), old)
    requests.complete(attempt, 'new-order', 'https://checkout.example.test/session')
    requests.end(attempt)
    assert.equal(storage.getItem(pendingOrderKey('91')), old)
    assert.equal(pendingOrderFromStorage(storage, '91', attempt.id)?.orderId, 'new-order')
    assert.equal(pendingOrderFromStorage(storage, '91', attempt.id)?.checkoutUrl, 'https://checkout.example.test/session')
    const next = requests.begin({ ...snapshot, id: 'next-click' })
    assert.equal(next.id, 'next-click')
  }
})

test('only an active request prevents duplicate clicks and remount submissions', () => {
  const storage = memoryStorage()
  const active: ActiveCheckouts = {}
  const requests = checkoutRequests(active, storage)
  const first = requests.begin(snapshot)
  assert.throws(() => checkoutRequests(active, storage).begin({ ...snapshot, id: 'duplicate' }), /already in progress/)
  // A failed/unknown response releases the in-flight lock; another explicit click can create anew.
  requests.end(first)
  assert.equal(checkoutRequests(active, storage).begin({ ...snapshot, id: 'next-click' }).id, 'next-click')
})

test('checkout return data preserves its submitted product type and original chapter target', () => {
  const storage = memoryStorage()
  const requests = checkoutRequests({}, storage)
  const chapter = { ...snapshot.chapter! }
  const captured = requests.begin({ ...snapshot, chapter })
  chapter.chapterId = '103'
  chapter.position = 3
  const order = requests.complete(captured, ' order-1 ')
  assert.equal(order.kind, 'member')
  assert.equal(order.returnTo, '/read/10/1')
  assert.deepEqual(order.chapter, snapshot.chapter)
  assert.deepEqual(pendingOrderFromStorage(storage, '91', captured.id)?.chapter, snapshot.chapter)
})

test('each checkout is stored independently for its account and attempt', () => {
  const storage = memoryStorage()
  const requests = checkoutRequests({}, storage)
  const first = requests.begin(snapshot)
  const second = requests.begin({ ...snapshot, id: 'attempt-2', userId: '92', kind: 'coin' })
  requests.complete(first, 'order-1')
  requests.complete(second, 'order-2')
  assert.equal(pendingOrderFromStorage(storage, '91', first.id)?.orderId, 'order-1')
  assert.equal(pendingOrderFromStorage(storage, '92', second.id)?.orderId, 'order-2')
  assert.equal(pendingOrderFromStorage(storage, '91', second.id), null)
})

test('a late response cannot replace a newer active checkout', () => {
  const storage = memoryStorage()
  const active: ActiveCheckouts = {}
  const requests = checkoutRequests(active, storage)
  const first = requests.begin(snapshot)
  requests.end(first)
  const second = requests.begin({ ...snapshot, id: 'attempt-2' })
  assert.throws(() => requests.complete(first, 'old-order'), /no longer active/)
  requests.end(first)
  assert.equal(active['91']?.id, second.id)
  requests.complete(second, 'new-order')
  assert.equal(pendingOrderFromStorage(storage, '91', second.id)?.orderId, 'new-order')
})

test('unavailable return-state storage fails before creating a request and malformed old data is ignored', () => {
  const storage = memoryStorage()
  const active: ActiveCheckouts = {}
  const requests = checkoutRequests(active, {
    ...storage,
    setItem: () => { throw new Error('Storage full') },
  })
  assert.throws(() => requests.begin(snapshot), /Storage full/)
  assert.equal(active['91'], undefined)
  storage.setItem(pendingOrderKey('91'), '{')
  assert.equal(pendingOrderFromStorage(storage, '91'), null)
  assert.equal(checkoutRequests(active, storage).begin(snapshot).id, snapshot.id)
})

test('subscription mutations and checkout share an account lock across remounts', () => {
  const storage = memoryStorage()
  const active: ActiveCheckouts = {}
  const actions: Record<string, string | undefined> = {}
  const request = () => checkoutRequests(active, storage, actions)
  const refund = request().beginAction({ owner: '91', id: 'refund-1' })
  assert.throws(() => request().begin(snapshot), /already in progress/)
  assert.throws(() => request().beginAction({ owner: '91', id: 'cancel-1' }), /already in progress/)
  const otherAccount = request().beginAction({ owner: '92', id: 'cancel-other' })
  request().endAction(refund)
  const checkout = request().begin(snapshot)
  assert.throws(() => request().beginAction({ owner: '91', id: 'refund-2' }), /already in progress/)
  request().end(checkout)
  const next = request().beginAction({ owner: '91', id: 'refund-2' })
  request().endAction(refund)
  assert.equal(actions['91'], next.id, 'late cleanup must not release a newer mutation')
  assert.equal(actions['92'], otherAccount.id, 'cleanup must not release another account')
})
