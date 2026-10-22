import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequestCache } from '../app/utils/requestCache.ts'

test('simultaneous catalog readers share a request and cached results expire', async () => {
  let time = 1000
  let calls = 0
  let release!: (value: string) => void
  const cache = createRequestCache(2, () => time)
  const load = () => {
    calls++
    return new Promise<string>((resolve) => {
      release = resolve
    })
  }
  const first = cache.read('en:guest:page1', load, 60)
  const second = cache.read('en:guest:page1', load, 60)
  await Promise.resolve()
  assert.equal(calls, 1)
  release('catalog')
  assert.deepEqual(await Promise.all([first, second]), ['catalog', 'catalog'])
  time += 59
  assert.equal(await cache.read('en:guest:page1', load, 60), 'catalog')
  assert.equal(calls, 1)
  time++
  const expired = cache.read('en:guest:page1', load, 60)
  await Promise.resolve()
  assert.equal(calls, 2)
  release('updated')
  assert.equal(await expired, 'updated')
})

test('failed requests are retryable and separate language/account keys never share results', async () => {
  const cache = createRequestCache()
  await assert.rejects(cache.read('en:guest', () => Promise.reject(new Error('offline')), 1000), /offline/)
  assert.equal(await cache.read('en:guest', async () => 'guest', 1000), 'guest')
  assert.equal(await cache.read('en:user1', async () => 'user1', 1000), 'user1')
  assert.equal(await cache.read('ja:user1', async () => 'Japanese', 1000), 'Japanese')
  assert.equal(await cache.read('en:guest', async () => 'wrong', 1000), 'guest')
})

test('catalog cache bounds retained entries during long browsing sessions', async () => {
  const cache = createRequestCache(2)
  for (const key of ['1', '2', '3']) await cache.read(key, async () => key, 1000)
  assert.equal(await cache.read('2', async () => 'unexpected reload', 1000), '2')
  assert.equal(await cache.read('1', async () => 'reloaded', 1000), 'reloaded')
})

test('refresh bypasses a cached language and shares the new request with page readers', async () => {
  const cache = createRequestCache()
  assert.equal(await cache.read('en:home', async () => 'old English', 60000), 'old English')
  cache.invalidate('en:home')
  let calls = 0
  const load = async () => {
    calls++
    return 'updated English'
  }
  const [prefetch, page] = await Promise.all([
    cache.read('en:home', load, 60000),
    cache.read('en:home', load, 60000),
  ])
  assert.equal(calls, 1)
  assert.equal(prefetch, 'updated English')
  assert.equal(page, 'updated English')
})

test('an invalidated request cannot overwrite or remove the new language request', async () => {
  const cache = createRequestCache()
  let oldResolve!: (value: string) => void
  let newResolve!: (value: string) => void
  const old = cache.read('en:home', () => new Promise<string>((resolve) => {
    oldResolve = resolve
  }), 60000)
  await Promise.resolve()
  cache.invalidate('en:home')
  const fresh = cache.read('en:home', () => new Promise<string>((resolve) => {
    newResolve = resolve
  }), 60000)
  await Promise.resolve()
  oldResolve('stale English')
  await old
  const page = cache.read('en:home', async () => 'duplicate request', 60000)
  assert.equal(page, fresh)
  newResolve('current English')
  assert.equal(await fresh, 'current English')
  assert.equal(await cache.read('en:home', async () => 'unexpected reload', 60000), 'current English')
})
