import worker from 'raw:../../pwa/service-worker.js'

export default defineEventHandler((event) => {
  // Keep development compilation and HMR outside service worker control.
  if (import.meta.dev) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', 'text/javascript; charset=utf-8')
  setHeader(event, 'Cache-Control', 'no-cache, no-store, must-revalidate')
  setHeader(event, 'Service-Worker-Allowed', '/')
  const version = useRuntimeConfig(event).app.buildId
  return `const BUILD_VERSION = ${JSON.stringify(version)};\n${worker}`
})
