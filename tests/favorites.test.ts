import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFavoriteState, hydrateFavorite, mutateFavorite, removeFavorites } from '../app/utils/favorites.ts'

function deferred() {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

test('save and remove update immediately, reject duplicate clicks, and resist stale details', async () => {
  const state = createFavoriteState()
  const save = deferred()
  const operation = mutateFavorite(state, '12', (removing) => {
    assert.equal(removing, false)
    return save.promise
  }, () => true)
  assert.deepEqual(state.ids, ['12'])
  assert.deepEqual(state.pending, ['12'])
  assert.equal(state.version, 0)
  hydrateFavorite(state, '12', false)
  await mutateFavorite(state, '12', async () => assert.fail('duplicate request'), () => true)
  assert.deepEqual(state.ids, ['12'])
  save.resolve()
  await operation
  assert.equal(state.version, 1)
  assert.deepEqual(state.pending, [])

  const remove = deferred()
  const removal = mutateFavorite(state, '12', (removing) => {
    assert.equal(removing, true)
    return remove.promise
  }, () => true)
  assert.deepEqual(state.ids, [])
  hydrateFavorite(state, '12', true)
  assert.deepEqual(state.ids, [])
  remove.resolve()
  await removal
  assert.equal(state.version, 2)
})

test('failed mutations roll back only the affected comic and allow retry', async () => {
  const state = createFavoriteState()
  hydrateFavorite(state, '12', true)
  const remove = deferred()
  const operation = mutateFavorite(state, '12', () => remove.promise, () => true)
  hydrateFavorite(state, '25', true)
  remove.reject(new Error('offline'))
  await assert.rejects(operation, /offline/)
  assert.deepEqual(new Set(state.ids), new Set(['12', '25']))
  assert.deepEqual(state.pending, [])
  assert.equal(Object.hasOwn(state.overrides, '12'), false)
  await mutateFavorite(state, '12', async () => {}, () => true)
  assert.deepEqual(state.ids, ['25'])
  await assert.rejects(mutateFavorite(state, '12', async () => {
    throw new Error('failed save')
  }, () => true))
  assert.deepEqual(state.ids, ['25'])
  assert.equal(state.overrides['12'], false)
})

test('an old account request cannot refresh or roll back the new account state', async () => {
  let active = createFavoriteState()
  const old = active
  const request = deferred()
  const operation = mutateFavorite(old, '12', () => request.promise, () => active === old)
  active = createFavoriteState()
  hydrateFavorite(active, '25', true)
  request.reject(new Error('expired'))
  await assert.rejects(operation)
  assert.deepEqual(active.ids, ['25'])
  assert.equal(active.version, 0)
  assert.equal(old.version, 0)
})

test('batch removal sends one deduplicated request and rolls back only the selection', async () => {
  const state = createFavoriteState()
  for (const id of ['12', '25', '36']) hydrateFavorite(state, id, true)
  const request = deferred()
  const operation = removeFavorites(state, ['12', '25', '12', 'missing'], async (ids) => {
    assert.deepEqual(ids, ['12', '25'])
    await request.promise
  }, () => true)
  assert.deepEqual(state.ids, ['36'])
  assert.deepEqual(state.pending, ['12', '25'])
  hydrateFavorite(state, '12', true)
  hydrateFavorite(state, '47', true)
  await removeFavorites(state, ['12'], async () => assert.fail('duplicate request'), () => true)
  request.reject(new Error('offline'))
  await assert.rejects(operation, /offline/)
  assert.deepEqual(new Set(state.ids), new Set(['12', '25', '36', '47']))
  assert.deepEqual(state.pending, [])
  assert.deepEqual(state.overrides, {})
  assert.equal(state.version, 1)
  await removeFavorites(state, ['12', '25'], async () => {}, () => true)
  assert.deepEqual(new Set(state.ids), new Set(['36', '47']))
  assert.equal(state.version, 2)
  hydrateFavorite(state, '25', true)
  assert.equal(state.ids.includes('25'), false)
})

test('a batch completed for a previous account cannot restore its records or refresh the list', async () => {
  const state = createFavoriteState()
  hydrateFavorite(state, '12', true)
  const request = deferred()
  let current = true
  const operation = removeFavorites(state, ['12'], () => request.promise, () => current)
  current = false
  request.reject(new Error('expired'))
  await assert.rejects(operation)
  assert.deepEqual(state.ids, [])
  assert.equal(state.version, 0)
})
