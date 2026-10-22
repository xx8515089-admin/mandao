/* global BUILD_VERSION */
const CACHE_PREFIX = 'mando-offline-'
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_VERSION}`
const OFFLINE_URL = '/offline.html'
const OFFLINE_ASSETS = [OFFLINE_URL, '/offline.js', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    await cache.addAll(OFFLINE_ASSETS.map(url => new Request(url, { cache: 'reload' })))
  })())
  // Updates wait until the user chooses to refresh or closes the old app.
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name)))
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  // Do not intercept APIs, authentication, payments or external chapter images.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await event.preloadResponse || await fetch(request)
      }
      catch {
        const cache = await caches.open(CACHE_NAME)
        return await cache.match(OFFLINE_URL) || Response.error()
      }
    })())
  }
  else if (!url.search && OFFLINE_ASSETS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      return await cache.match(url.pathname) || fetch(request)
    })())
  }
  // SSR HTML, Nuxt payloads and all business data are never written to Cache Storage.
})
