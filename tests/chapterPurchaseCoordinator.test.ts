import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError } from '../app/utils/api.ts'
import { createChapterPurchaseCoordinator } from '../app/utils/chapterPurchaseCoordinator.ts'

const target = { comicId: '10', chapterId: '102', position: 2 }
function fixture() {
  const stored = new Map<string, string>()
  const calls: string[] = []
  const actions = {
    userId: '91', current: () => true, isMember: () => false,
    storage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => { stored.set(key, value) },
      removeItem: (key: string) => { stored.delete(key) },
    },
    read: async () => {
      calls.push('read')
      return 'chapter images'
    },
    buy: async () => { calls.push('buy') },
  }
  return { actions, stored, calls, coordinator: createChapterPurchaseCoordinator<string>() }
}

test('simultaneous chapter actions buy once, and remounted callers verify access without buying again', async () => {
  const f = fixture()
  const results = await Promise.all([f.coordinator.purchase(target, f.actions), f.coordinator.purchase(target, f.actions)])
  assert.deepEqual(f.calls, ['buy'])
  assert.equal(results[0].individuallyPurchased, true)
  const resumed = await createChapterPurchaseCoordinator<string>().purchase(target, f.actions)
  assert.deepEqual(f.calls, ['buy', 'read'])
  assert.deepEqual(resumed, { chapter: 'chapter images', individuallyPurchased: true })
})

test('a lost purchase response survives reload and verifies access without a second debit', async () => {
  const f = fixture()
  f.actions.buy = async () => {
    f.calls.push('buy')
    throw new ApiError('Lost response', -503)
  }
  await assert.rejects(f.coordinator.purchase(target, f.actions), /Lost response/)
  const resumed = await createChapterPurchaseCoordinator<string>().purchase(target, f.actions)
  assert.deepEqual(f.calls, ['buy', 'read'])
  // Access may be from membership or another grant; do not turn it into ownership.
  assert.deepEqual(resumed, { chapter: 'chapter images', individuallyPurchased: false })
})

test('an unresolved purchase remains blocked while chapter access is still denied', async () => {
  const f = fixture()
  f.actions.buy = async () => {
    f.calls.push('buy')
    throw new ApiError('Server unavailable', 500)
  }
  await assert.rejects(f.coordinator.purchase(target, f.actions))
  f.actions.read = async () => {
    f.calls.push('read')
    throw new ApiError('Locked', -101)
  }
  await assert.rejects(createChapterPurchaseCoordinator<string>().purchase(target, f.actions), /being confirmed/)
  await assert.rejects(f.coordinator.purchase(target, f.actions), /being confirmed/)
  assert.deepEqual(f.calls, ['buy', 'read', 'read'])
})

test('known balance and login rejection permit a later deliberate purchase', async () => {
  for (const code of [-102, -401]) {
    const f = fixture()
    f.actions.buy = async () => {
      f.calls.push('buy')
      throw new ApiError('Rejected', code)
    }
    await assert.rejects(f.coordinator.purchase(target, f.actions))
    assert.equal(f.stored.size, 0)
    f.actions.buy = async () => {
      f.calls.push('buy')
    }
    await f.coordinator.purchase(target, f.actions)
    assert.deepEqual(f.calls, ['buy', 'buy'])
  }
})

test('members do not buy and another account cannot use a previous account receipt', async () => {
  const f = fixture()
  f.actions.isMember = () => true
  assert.deepEqual(await f.coordinator.purchase(target, f.actions), { individuallyPurchased: false })
  assert.deepEqual(f.calls, [])
  f.actions.isMember = () => false
  await f.coordinator.purchase(target, f.actions)
  f.actions.userId = '92'
  await f.coordinator.purchase(target, f.actions)
  assert.deepEqual(f.calls, ['buy', 'buy'])
  assert.equal(f.stored.size, 2)
})

test('only a confirmed preflight session rejection permits a retry; unknown conflict preserves receipt', async () => {
  for (const requestNotSent of [true, false]) {
    const f = fixture()
    f.actions.buy = async () => {
      throw new ApiError('Session changed', -409, requestNotSent)
    }
    await assert.rejects(f.coordinator.purchase(target, f.actions))
    assert.equal(f.stored.size, requestNotSent ? 0 : 1)
  }
})

test('storage failure or corruption blocks a charge rather than losing recovery state', async () => {
  const f = fixture()
  f.actions.storage.setItem = () => {
    throw new Error('Storage denied')
  }
  await assert.rejects(f.coordinator.purchase(target, f.actions), /Unable to save/)
  assert.deepEqual(f.calls, [])
  f.stored.set('mando-chapter-purchase-v1:91:102', 'invalid json')
  await assert.rejects(f.coordinator.purchase(target, f.actions), /recovery data/)
  assert.deepEqual(f.calls, [])
})

test('account and membership are rechecked after waiting for another tab lock', async () => {
  const f = fixture()
  const changed = { ...f.actions, lock: async (_key: string, run: () => Promise<unknown>) => {
    f.actions.current = () => false
    return run()
  } }
  // The current callback must read live state, as the composable does.
  changed.current = () => f.actions.current()
  await assert.rejects(f.coordinator.purchase(target, changed as typeof f.actions), /account changed/)
  assert.deepEqual(f.calls, [])
  f.actions.current = () => true
  const member = { ...f.actions, isMember: () => f.actions.isMember(), lock: async (_key: string, run: () => Promise<unknown>) => {
    f.actions.isMember = () => true
    return run()
  } }
  assert.deepEqual(await f.coordinator.purchase(target, member as typeof f.actions), { individuallyPurchased: false })
  assert.deepEqual(f.calls, [])
})

test('two app instances sharing a browser lock cannot race their receipts and double charge', async () => {
  const f = fixture()
  let tail = Promise.resolve<unknown>(undefined)
  const lock = <T>(_key: string, run: () => Promise<T>): Promise<T> => {
    const result = tail.then(run)
    tail = result.catch(() => {})
    return result
  }
  await Promise.all([
    f.coordinator.purchase(target, { ...f.actions, lock }),
    createChapterPurchaseCoordinator<string>().purchase(target, { ...f.actions, lock }),
  ])
  assert.deepEqual(f.calls, ['buy', 'read'])
})

test('atomic receipts prevent two tabs buying without Web Locks and refresh account only after confirmation', async () => {
  const f = fixture()
  const key = 'mando-chapter-purchase-v1:91:102'
  let start!: () => void
  let finish!: () => void
  const started = new Promise<void>((resolve) => {
    start = resolve
  })
  const waiting = new Promise<void>((resolve) => {
    finish = resolve
  })
  const actions = {
    ...f.actions,
    storage: {
      reserve: async (key: string, pending: string) => {
        const previous = f.actions.storage.getItem(key)
        if (previous === null) f.actions.storage.setItem(key, pending)
        return previous
      },
      setItem: async (key: string, value: string) => f.actions.storage.setItem(key, value),
      removeItem: async (key: string) => f.actions.storage.removeItem(key),
    },
    buy: async () => {
      assert.equal(JSON.parse(f.stored.get(key)!).state, 'buying')
      f.calls.push('buy')
      start()
      await waiting
    },
    read: async () => {
      f.calls.push('read')
      if (JSON.parse(f.stored.get(key)!).state === 'buying') throw new ApiError('Locked', -101)
      return 'chapter images'
    },
    onConfirmed: () => {
      assert.equal(JSON.parse(f.stored.get(key)!).state, 'purchased')
      f.calls.push('refresh account')
    },
  }
  const first = f.coordinator.purchase(target, actions)
  await started
  const anotherTab = createChapterPurchaseCoordinator<string>()
  await assert.rejects(anotherTab.purchase(target, actions), /being confirmed/)
  finish()
  await first
  assert.deepEqual(f.calls, ['buy', 'read', 'refresh account'])
  assert.equal((await anotherTab.purchase(target, actions)).chapter, 'chapter images')
  assert.deepEqual(f.calls, ['buy', 'read', 'refresh account', 'read', 'refresh account'])
})

test('an account change during atomic receipt reservation releases it before any charge', async () => {
  const f = fixture()
  let current = true
  await assert.rejects(f.coordinator.purchase(target, {
    ...f.actions,
    current: () => current,
    storage: {
      reserve: async (key, pending) => {
        f.actions.storage.setItem(key, pending)
        current = false
        return null
      },
      setItem: async (key, value) => f.actions.storage.setItem(key, value),
      removeItem: async key => f.actions.storage.removeItem(key),
    },
  }), /account changed/)
  assert.equal(f.stored.size, 0)
  assert.deepEqual(f.calls, [])
})

test('leaving during a successful debit preserves its receipt without granting the abandoned page access', async () => {
  const f = fixture()
  f.actions.buy = async () => {
    f.calls.push('buy')
    f.actions.current = () => false
  }
  await assert.rejects(f.coordinator.purchase(target, f.actions), /account changed/)
  f.actions.current = () => true
  const result = await createChapterPurchaseCoordinator<string>().purchase(target, f.actions)
  assert.deepEqual(result, { chapter: 'chapter images', individuallyPurchased: true })
  assert.deepEqual(f.calls, ['buy', 'read'])
})
