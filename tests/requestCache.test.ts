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
