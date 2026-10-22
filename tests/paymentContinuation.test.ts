import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError } from '../app/utils/api.ts'
import { continuePaidChapter, paymentChapter, restorePendingOrder, type PendingOrder } from '../app/utils/paymentContinuation.ts'

const chapter = { comicId: '10', chapterId: '102', position: 2 }
const base: PendingOrder = { orderId: 'order-1', userId: '91', kind: 'coin', chapter, returnTo: '/comic/10' }
const denied = () => {
  throw new ApiError('Locked', -101)
}

test('checkout persistence restores the exact chapter and rejects other accounts or unsafe targets', () => {
  assert.deepEqual(restorePendingOrder(JSON.parse(JSON.stringify(base)), '91')?.chapter, chapter)
  assert.equal(restorePendingOrder(base, '92'), null)
  assert.equal(restorePendingOrder({ ...base, returnTo: '//example.com' }, '91')?.returnTo, '/bookshelf')
  for (const invalid of [null, { ...chapter, position: 0 }, { ...chapter, position: '2' }, { ...chapter, chapterId: '1e2' }, { ...chapter, comicId: '../10' }]) {
    assert.equal(paymentChapter(invalid), undefined)
  }
  assert.equal(restorePendingOrder({ orderId: 'legacy', userId: '91', returnTo: '/comic/10' }, '91')?.chapter, undefined)
})

test('membership and already unlocked coin orders read without a chapter charge', async () => {
  for (const kind of ['member', 'coin'] as const) {
    assert.equal(await continuePaidChapter({ ...base, kind }, {
      read: async () => 'pages', buy: async () => assert.fail('accessible chapter must not be charged'),
      savePurchase: () => assert.fail('no purchase state needed'),
    }), 'pages')
  }
  await assert.rejects(continuePaidChapter({ ...base, kind: 'member' }, {
    read: async () => denied(), buy: async () => assert.fail('membership activation must never spend coins'),
    savePurchase: () => assert.fail('no coin purchase for a membership order'),
  }), /membership is activating/)
})

test('confirmed coin recharge purchases the original chapter once and then loads its pages', async () => {
  const calls: string[] = []
  let unlocked = false
  assert.equal(await continuePaidChapter(base, {
    read: async () => {
      calls.push('read')
      return unlocked ? 'pages' : denied()
    },
    buy: async () => {
      calls.push('buy')
      unlocked = true
    },
    savePurchase: state => calls.push(String(state)),
  }), 'pages')
  assert.deepEqual(calls, ['read', 'buying', 'buy', 'purchased', 'read'])
})

test('an existing member returning from a coin payment never receives an automatic coin charge', async () => {
  await assert.rejects(continuePaidChapter(base, {
    isMember: () => true,
    read: async () => denied(),
    buy: async () => assert.fail('member must not be charged even if chapter access is stale'),
    savePurchase: () => assert.fail('member must not start a coin purchase'),
  }), /membership is activating/)
})

test('lost purchase responses and refreshes check access without charging twice', async () => {
  let stored = { ...base }
  await assert.rejects(continuePaidChapter(stored, {
    read: async () => denied(),
    buy: async () => { throw new ApiError('Response lost', -503) },
    savePurchase: (state) => { stored = { ...stored, chapterPurchase: state } },
  }), /Response lost/)
  assert.equal(stored.chapterPurchase, 'buying')
  const restored = restorePendingOrder(JSON.parse(JSON.stringify(stored)), '91')!
  await assert.rejects(continuePaidChapter(restored, {
    read: async () => denied(), buy: async () => assert.fail('uncertain purchase must not be repeated'), savePurchase: () => {},
  }), /purchase is being confirmed/)
  assert.equal(await continuePaidChapter(restored, {
    read: async () => 'pages', buy: async () => assert.fail('already purchased'), savePurchase: () => {},
  }), 'pages')
})

test('failed access checks never trigger a purchase, and rejected purchases remain retryable', async () => {
  for (const code of [-401, -503, -404]) {
    await assert.rejects(continuePaidChapter(base, {
      read: async () => { throw new ApiError('Unavailable', code) },
      buy: async () => assert.fail('only an explicit payment gate permits purchasing'), savePurchase: () => {},
    }), /Unavailable/)
  }
  const states: Array<string | undefined> = []
  await assert.rejects(continuePaidChapter(base, {
    read: async () => denied(), buy: async () => { throw new ApiError('Insufficient', -102) },
    savePurchase: state => states.push(state),
  }), /Insufficient/)
  assert.deepEqual(states, ['buying', undefined])
})
