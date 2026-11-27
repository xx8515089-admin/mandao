import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createChapterNavigation } from '../app/utils/chapterNavigation.ts'
import { ApiError } from '../app/utils/api.ts'
import type { Comic } from '../app/types/comic.ts'
import type { PaymentChapter } from '../app/utils/paymentContinuation.ts'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function fixture() {
  const comic = { id: '10', chapterList: [
    { id: '101', number: 1, title: 'First', coins: 0, readable: true },
    { id: '102', number: 2, title: 'Second', coins: 50, readable: false, requiresLogin: true },
  ] } as Comic
  const state = { loggedIn: true, member: false, automatic: true }
  const events: unknown[] = []
  const actions = {
    comic: (): Comic | undefined => comic,
    access: () => state,
    current: () => () => true,
    pending: (value: boolean) => { events.push(['pending', value]) },
    buy: async (target: PaymentChapter) => {
      events.push(['buy', target.chapterId])
      return { individuallyPurchased: true }
    },
    gate: async (panel: 'login' | 'unlock', target: PaymentChapter) => { events.push([panel, target]) },
    read: async (target: PaymentChapter) => { events.push(['read', target]) },
    failed: async (error: unknown, target?: PaymentChapter) => {
      events.push(['failed', error, target])
      return false
    },
  }
  return { comic, state, events, actions }
}
const next = { comicId: '10', chapterId: '102', position: 2 }

test('next chapter stays on the current page until auto purchase finishes, deduplicating link/pull gestures', async () => {
  const { comic, actions, events } = fixture()
  const purchase = deferred()
  actions.buy = async (target) => {
    events.push(['buy', target.chapterId])
    await purchase.promise
    return { individuallyPurchased: true }
  }
  const open = createChapterNavigation(actions)
  const first = open(2)
  assert.deepEqual(events, [['pending', true], ['buy', '102']])
  assert.equal(comic.chapterList![1]!.readable, false)
  assert.equal(await open(2), 'cancelled')
  assert.equal(events.length, 2, 'repeated Next/pull does not send another purchase')
  purchase.resolve()
  assert.equal(await first, 'opened')
  assert.equal(comic.chapterList![1]!.readable, true)
  assert.deepEqual(events, [['pending', true], ['buy', '102'], ['read', next], ['pending', false]])
  await open(2)
  assert.equal(events.filter(event => (event as string[])[0] === 'buy').length, 1, 'reopening an unlocked chapter does not charge again')
})

test('a confirmed purchase opens the reader even if the cached chapter list still shows it locked', async () => {
  const { comic, state, actions, events } = fixture()
  const open = createChapterNavigation({ ...actions, confirmedPurchase: id => id === '102' })
  assert.equal(comic.chapterList![1]!.readable, false)
  for (const automatic of [true, false]) {
    state.automatic = automatic
    events.length = 0
    assert.equal(await open(2), 'opened')
    assert.deepEqual(events, [['pending', true], ['read', next], ['pending', false]])
  }
  state.loggedIn = false
  events.length = 0
  assert.equal(await open(2), 'sheet')
  assert.deepEqual(events, [['pending', true], ['login', next], ['pending', false]])
})

test('insufficient coins, expired login and purchase failures keep the old chapter and carry the NEXT target', async () => {
  for (const code of [-102, -401, -503]) {
    const { comic, actions, events } = fixture()
    const error = new ApiError('Purchase failed', code)
    actions.buy = async () => {
      throw error
    }
    actions.failed = async (error, target) => {
      events.push(['failed', error, target])
      return code === -102 || code === -401
    }
    assert.equal(await createChapterNavigation(actions)(2), code === -503 ? 'failed' : 'sheet')
    assert.deepEqual(events, [['pending', true], ['failed', error, next], ['pending', false]])
    assert.equal(comic.chapterList![1]!.readable, false)
  }
})

test('manual purchase and guest sign-in open a gate for the next chapter without buying or navigating', async () => {
  for (const loggedIn of [true, false]) {
    const { state, actions, events } = fixture()
    state.automatic = false
    state.loggedIn = loggedIn
    const open = createChapterNavigation(actions)
    for (let attempt = 0; attempt < 2; attempt++) {
      events.length = 0
      assert.equal(await open(2), 'sheet')
      assert.deepEqual(events, [['pending', true], [loggedIn ? 'unlock' : 'login', next], ['pending', false]])
    }
  }
})

test('a rejected sheet or reader route reports a navigation failure', async () => {
  const { state, actions } = fixture()
  state.automatic = false
  const open = createChapterNavigation({
    ...actions,
    gate: async () => new Error('Sheet navigation interrupted'),
    read: async () => false,
  })
  assert.equal(await open(2), 'failed')
  state.member = true
  assert.equal(await open(2), 'failed')
})

test('membership, free and individually unlocked chapters read directly without coin purchase', async () => {
  for (const kind of ['member', 'free', 'unlocked']) {
    for (const automatic of [true, false]) {
      const { comic, state, actions, events } = fixture()
      state.automatic = automatic
      if (kind === 'member') state.member = true
      if (kind === 'free') comic.chapterList![1]!.coins = 0
      if (kind === 'unlocked') comic.chapterList![1]!.readable = true
      assert.equal(await createChapterNavigation(actions)(2), 'opened')
      assert.deepEqual(events, [['pending', true], ['read', next], ['pending', false]])
      if (kind === 'member') assert.equal(comic.chapterList![1]!.readable, false)
    }
  }
})

test('local-history readers resolve a missing directory BEFORE navigating or buying; loaded lists need no refetch', async () => {
  const { comic, actions, events } = fixture()
  const directory = deferred()
  const missing = createChapterNavigation({ ...actions, comic: () => undefined, ensureComic: async () => {
    await directory.promise
    return comic
  } })
  const opening = missing(2)
  assert.deepEqual(events, [['pending', true]])
  directory.resolve()
  await opening
  assert.deepEqual(events, [['pending', true], ['buy', '102'], ['read', next], ['pending', false]])
  await createChapterNavigation({ ...actions, ensureComic: () => {
    throw new Error('unexpected directory request')
  } })(2)
  assert.equal(events.filter(event => (event as string[])[0] === 'failed').length, 0)
})

test('leaving the page or changing account during purchase never pulls the reader back', async () => {
  const { actions, events } = fixture()
  const purchase = deferred()
  let active = true
  actions.current = () => () => active
  actions.buy = async () => {
    await purchase.promise
    return { individuallyPurchased: true }
  }
  const opening = createChapterNavigation(actions)(2)
  active = false
  purchase.resolve()
  assert.equal(await opening, 'cancelled')
  assert.deepEqual(events, [['pending', true], ['pending', false]])
})

test('membership access discovered during purchase never becomes permanent chapter ownership', async () => {
  const { comic, actions, events } = fixture()
  actions.buy = async (target) => {
    events.push(['verify-access', target])
    return { individuallyPurchased: false }
  }
  assert.equal(await createChapterNavigation(actions)(2), 'opened')
  assert.equal(comic.chapterList![1]!.readable, false)
  assert.deepEqual(events, [['pending', true], ['verify-access', next], ['read', next], ['pending', false]])
})

test('late purchase results cannot change a previous account permission snapshot', async () => {
  const { comic, actions, events } = fixture()
  const purchase = deferred()
  let current = true
  actions.current = () => () => current
  actions.buy = async () => {
    await purchase.promise
    return { individuallyPurchased: true }
  }
  const opening = createChapterNavigation(actions)(2)
  current = false
  purchase.resolve()
  assert.equal(await opening, 'cancelled')
  assert.equal(comic.chapterList![1]!.readable, false)
  assert.deepEqual(events, [['pending', true], ['pending', false]])
})

test('login continuation waits for current account permissions instead of purchasing from the guest snapshot', async () => {
  for (const kind of ['manual', 'automatic', 'member', 'purchased']) {
    const { comic: guestComic, state, actions, events } = fixture()
    state.loggedIn = false
    let selected: PaymentChapter | undefined
    actions.gate = async (panel, target) => {
      assert.equal(panel, 'login')
      selected = target
    }
    await createChapterNavigation(actions)(2)
    assert.deepEqual(selected, next)
    state.loggedIn = true
    state.member = kind === 'member'
    state.automatic = kind !== 'manual'
    const signedInComic = { ...guestComic, chapterList: guestComic.chapterList!.map(chapter => ({ ...chapter, readable: chapter.readable || kind === 'purchased' })) }
    const directory = deferred()
    events.length = 0
    actions.gate = async (panel, target) => {
      events.push([panel, target])
    }
    const opening = createChapterNavigation({
      ...actions,
      refreshAccess: true,
      ensureComic: async () => {
        await directory.promise
        return signedInComic
      },
    })(selected!.position)
    assert.deepEqual(events, [['pending', true]], 'no purchase or navigation while account permissions are pending')
    directory.resolve()
    await opening
    const expected = kind === 'manual' ? [['unlock', next]] : kind === 'automatic' ? [['buy', '102'], ['read', next]] : [['read', next]]
    assert.deepEqual(events, [['pending', true], ...expected, ['pending', false]])
    assert.equal(guestComic.chapterList![1]!.readable, false)
    assert.equal(signedInComic.chapterList[1]!.readable, kind === 'automatic' || kind === 'purchased')
  }
})

test('missing/invalid next chapters and directory errors cannot trigger purchases or navigation', async () => {
  for (const position of [0, -1, 1.5, 3, NaN]) {
    const { actions, events } = fixture()
    assert.equal(await createChapterNavigation(actions)(position), 'failed')
    assert.equal(events.length, 3)
    assert.equal((events[1] as unknown[])[0], 'failed')
    assert.equal((events[1] as unknown[])[2], undefined)
  }
  const { actions, events } = fixture()
  const error = new Error('Directory unavailable')
  await createChapterNavigation({ ...actions, comic: () => undefined, ensureComic: async () => {
    throw error
  } })(2)
  assert.deepEqual(events, [['pending', true], ['failed', error, undefined], ['pending', false]])
})
