import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const workerSource = await readFile(new URL('../pwa/service-worker.js', import.meta.url), 'utf8')
const origin = 'https://mando.example'
type WorkerRequest = { url: string, method: string, mode: string }

function worker() {
  const listeners = new Map<string, (event: unknown) => void>()
  const stored = new Map<string, Map<string, Response>>()
  const fetched: WorkerRequest[] = []
  const precached: Request[] = []
  let network: (request: WorkerRequest) => Promise<Response> = async () => new Response('live')
  let claimed = 0
  let skipped = 0
  let preloaded = 0
  const cache = (name: string) => {
    if (!stored.has(name)) stored.set(name, new Map())
    const entries = stored.get(name)!
    return {
      async addAll(requests: Request[]) {
        for (const request of requests) {
          precached.push(request)
          entries.set(new URL(request.url).pathname, new Response(`cached:${new URL(request.url).pathname}`))
        }
      },
      async match(path: string) { return entries.get(path)?.clone() },
    }
  }
  runInNewContext(workerSource, {
    BUILD_VERSION: 'test-build',
    URL,
    Request: class extends Request {
      constructor(input: string, init?: RequestInit) { super(new URL(input, origin), init) }
    },
    Response,
    caches: {
      async open(name: string) { return cache(name) },
      async keys() { return [...stored.keys()] },
      async delete(name: string) { return stored.delete(name) },
    },
    fetch(request: WorkerRequest) {
      fetched.push(request)
      return network(request)
    },
    self: {
      location: { origin },
      addEventListener(name: string, listener: (event: unknown) => void) { listeners.set(name, listener) },
      registration: { navigationPreload: { async enable() { preloaded++ } } },
      clients: { async claim() { claimed++ } },
      async skipWaiting() { skipped++ },
    },
  })
  return {
    stored, precached, fetched,
    get claimed() { return claimed },
    get skipped() { return skipped },
    get preloaded() { return preloaded },
    setNetwork(value: typeof network) { network = value },
    async lifecycle(name: string, data?: unknown) {
      const pending: Promise<unknown>[] = []
      listeners.get(name)!({
        data,
        waitUntil(promise: Promise<unknown>) { pending.push(promise) },
      })
      await Promise.all(pending)
    },
    fetch(path: string, options: { method?: string, mode?: string, preload?: Response } = {}) {
      let response: Promise<Response> | undefined
      listeners.get('fetch')!({
        request: { url: new URL(path, origin).href, method: options.method || 'GET', mode: options.mode || 'cors' },
        preloadResponse: Promise.resolve(options.preload),
        respondWith(promise: Promise<Response>) { response = promise },
      })
      return response
    },
  }
}

test('PWA precaches only its public offline page, script and brand icon', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  assert.deepEqual(sw.precached.map(request => new URL(request.url).pathname), ['/offline.html', '/offline.js', '/favicon.svg'])
  assert.ok(sw.precached.every(request => request.cache === 'reload'))
  assert.equal(sw.skipped, 0, 'installation must not force an update into an open reader')
})

test('PWA bypasses APIs, writes, Nuxt payloads and external chapter images', () => {
  const sw = worker()
  for (const path of ['/api/session', '/api/auth/google', '/api/backend/user/info', '/api/backend/pay/order', '/_nuxt/builds/latest.json', '/_payload.json', 'https://images.example/paid-chapter.webp']) {
    assert.equal(sw.fetch(path), undefined, path)
  }
  assert.equal(sw.fetch('/api/session', { mode: 'navigate' }), undefined)
  assert.equal(sw.fetch('/payment/result', { method: 'POST', mode: 'navigate' }), undefined)
  assert.equal(sw.stored.size, 0)
})

test('online navigation uses fresh HTML without storing it, including account and payment pages', async () => {
  const sw = worker()
  for (const path of ['/', '/account/settings', '/payment/result?order=123', '/read/story/12']) {
    assert.equal(await (await sw.fetch(path, { mode: 'navigate' }))?.text(), 'live')
  }
  assert.equal(sw.stored.size, 0)
  const response = await sw.fetch('/', { mode: 'navigate', preload: new Response('preloaded HTML') })
  assert.equal(await response?.text(), 'preloaded HTML')
  assert.equal(sw.fetched.length, 4, 'navigation preload must not cause a second SSR/API request')
})

test('only network failures return the offline page; HTTP errors retain their real status', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  sw.setNetwork(async () => {
    throw new TypeError('offline')
  })
  assert.equal(await (await sw.fetch('/read/story/12', { mode: 'navigate' }))?.text(), 'cached:/offline.html')
  assert.equal(await (await sw.fetch('/offline.js'))?.text(), 'cached:/offline.js')
  sw.setNetwork(async () => new Response('server unavailable', { status: 503 }))
  assert.equal((await sw.fetch('/', { mode: 'navigate' }))?.status, 503)
  assert.equal(sw.stored.get('mando-offline-test-build')?.size, 3)
})

test('updates remove only old ManDao offline caches and require an explicit skip-waiting message', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  sw.stored.set('mando-offline-old-build', new Map())
  sw.stored.set('unrelated-cache', new Map())
  await sw.lifecycle('message', { type: 'UNKNOWN' })
  assert.equal(sw.skipped, 0)
  await sw.lifecycle('message', { type: 'SKIP_WAITING' })
  assert.equal(sw.skipped, 1)
  await sw.lifecycle('activate')
  assert.deepEqual([...sw.stored.keys()].sort(), ['mando-offline-test-build', 'unrelated-cache'])
  assert.equal(sw.claimed, 1)
  assert.equal(sw.preloaded, 1)
})

test('manifest has a stable identity and real PNG icons with correct installation sizes', async () => {
  const manifest = JSON.parse(await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'))
  assert.equal(manifest.id, '/')
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.scope, '/')
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable'))
  for (const icon of [...manifest.icons, { src: '/icons/apple-touch-icon.png', sizes: '180x180' }]) {
    const png = await readFile(new URL(`../public${icon.src}`, import.meta.url))
    assert.equal(png.subarray(1, 4).toString(), 'PNG')
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes)
  }
})
