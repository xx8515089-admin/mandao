import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, ref, shallowRef } from 'vue'
import { useInfinitePages, type CatalogPage } from '../app/composables/useInfinitePages.ts'

type Item = { id: string }
const list = (...ids: string[]) => ids.map(id => ({ id }))
function deferred() {
  let resolve!: (page: CatalogPage<Item>) => void
  let reject!: (error: Error) => void
  const promise = new Promise<CatalogPage<Item>>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

test('scroll loads append in order, deduplicate overlaps and share an in-flight page', async () => {
  const scope = effectScope()
  const response = deferred()
  const requested: number[] = []
  const state = scope.run(() => useInfinitePages(
    () => 'all',
    () => ({ key: 'all', list: list('1', '2'), total: 6 }),
    async (page) => {
      requested.push(page)
      return response.promise
    },
    2,
  ))!
  try {
    const loading = state.loadMore()
    await state.loadMore()
    assert.deepEqual(requested, [2])
    assert.deepEqual(state.items.value, list('1', '2'), 'the existing list stays visible while loading')
    response.resolve({ list: list('2', '3'), total: 4 })
    await loading
    assert.deepEqual(state.items.value, list('1', '2', '3'))
    assert.equal(state.total.value, 4)
    assert.equal(state.hasMore.value, false)
    await state.loadMore()
    assert.deepEqual(requested, [2], 'reaching the backend total stops loading')
  }
  finally { scope.stop() }
})

test('a failed next page keeps previous comics and retry requests the same page', async () => {
  const scope = effectScope()
  const requested: number[] = []
  const state = scope.run(() => useInfinitePages(
    () => 'all',
    () => ({ key: 'all', list: list('1', '2'), total: 10 }),
    async (page) => {
      requested.push(page)
      if (requested.length === 1) throw new Error('offline')
      return { list: [], total: 10 }
    },
    2,
  ))!
  try {
    await state.loadMore()
    assert.equal(state.page.value, 1)
    assert.match(String(state.error.value), /offline/)
    assert.deepEqual(state.items.value, list('1', '2'))
    await state.loadMore()
    assert.deepEqual(requested, [2, 2])
    assert.equal(state.error.value, undefined)
    assert.equal(state.hasMore.value, false, 'an empty page terminates even if total is stale')
  }
  finally { scope.stop() }
})

test('changing filters and switching back cannot mix late results or clear newer loading state', async () => {
  const scope = effectScope()
  const key = ref('A')
  const first = shallowRef({ key: 'A', list: list('a1', 'a2'), total: 8 })
  const responses = [deferred(), deferred(), deferred()]
  let calls = 0
  const state = scope.run(() => useInfinitePages(() => key.value, () => first.value, () => responses[calls++]!.promise, 2))!
  try {
    const oldA = state.loadMore()
    key.value = 'B'
    assert.deepEqual(state.items.value, [], 'old first-page data is hidden immediately')
    first.value = { key: 'B', list: list('b1', 'b2'), total: 8 }
    const oldB = state.loadMore()
    key.value = 'A'
    first.value = { key: 'A', list: list('new-a1', 'new-a2'), total: 4 }
    const current = state.loadMore()
    responses[0]!.resolve({ list: list('old-a3', 'old-a4'), total: 8 })
    responses[1]!.reject(new Error('old filter failed'))
    await Promise.all([oldA, oldB])
    assert.deepEqual(state.items.value, list('new-a1', 'new-a2'))
    assert.equal(state.pending.value, true)
    assert.equal(state.error.value, undefined)
    responses[2]!.resolve({ list: list('new-a3', 'new-a4'), total: 4 })
    await current
    assert.deepEqual(state.items.value, list('new-a1', 'new-a2', 'new-a3', 'new-a4'))
    assert.equal(state.hasMore.value, false)
  }
  finally { scope.stop() }
})

test('leaving the page ignores its outstanding response', async () => {
  const scope = effectScope()
  const response = deferred()
  const state = scope.run(() => useInfinitePages(
    () => 'all', () => ({ key: 'all', list: list('1', '2'), total: 4 }), () => response.promise, 2,
  ))!
  const loading = state.loadMore()
  scope.stop()
  response.resolve({ list: list('3', '4'), total: 4 })
  await loading
  assert.deepEqual(state.items.value, list('1', '2'))
})
