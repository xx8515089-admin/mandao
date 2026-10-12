import { backendRoutes, sessionCookie } from '../../utils/backend'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const path = getRouterParam(event, 'path') || ''
  if (!Object.hasOwn(backendRoutes, path) || backendRoutes[path] !== event.method)
    throw createError({ statusCode: 404, statusMessage: 'Unknown API route' })
  // Browser mutations must originate from this application, including login.
  const origin = getHeader(event, 'origin')
  if (event.method === 'POST' && origin && origin !== getRequestURL(event).origin)
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  const config = useRuntimeConfig(event)
  if (!config.backendBase || !config.packageName)
    throw createError({ statusCode: 503, statusMessage: 'API environment is not configured', data: { message: 'API environment is not configured. Set NUXT_BACKEND_BASE and NUXT_PACKAGE_NAME.' } })
  const query = getQuery(event)
  const language = String(query.comics_language || 'en')
  const token = getCookie(event, sessionCookie)
  const headers: Record<string, string> = {
    'X-Package-Name': config.packageName,
    'device': 'web',
    'R-18': '0',
  }
  if (token) headers.Authorization = token
  if (config.channelId) headers['X-Channel-Id'] = config.channelId
  const body = event.method === 'POST' ? await readBody(event) : undefined
  // App JSON fields override Query values upstream. Keep the configured product
  // context consistent even when callers send those fields in a request body.
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    delete body.channelId
    delete body.channel_id
    delete body.device
    delete body.comics_language
    delete body.comicsLanguage
    delete body.r18
    delete body.r_18
  }
  const url = new URL(`${config.backendBase.replace(/\/$/, '')}/${path}`)
  for (const [key, value] of Object.entries(query)) {
    if (['channelId', 'channel_id', 'device', 'comics_language', 'comicsLanguage', 'r18', 'r_18'].includes(key) || value == null) continue
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(item))
  }
  url.searchParams.set('comics_language', ['en', 'de', 'fr', 'ja', 'es', 'pt'].includes(language) ? language : 'en')
  if (config.channelId) url.searchParams.set('channelId', config.channelId)
  let result: Record<string, unknown>
  try {
    result = await $fetch<Record<string, unknown>>(url.href, {
      method: event.method as 'GET' | 'POST', headers, body, timeout: 15000, retry: 0,
    })
  }
  catch {
    // Do not expose upstream URLs, authorization headers or request bodies in errors.
    throw createError({ statusCode: 502, statusMessage: 'Backend service unavailable' })
  }
  if (!result || typeof result !== 'object' || typeof result.code !== 'number')
    throw createError({ statusCode: 502, statusMessage: 'Invalid backend response' })
  if (result.code === -401) deleteCookie(event, sessionCookie, { path: '/' })
  if (result.code === 500) return { code: 500, message: 'Service temporarily unavailable. Please try again later.', data: null }
  if (path === 'api/user/register' && result.code === 0) {
    const data = result.data as { authorization?: string, info?: unknown } | undefined
    if (typeof data?.authorization !== 'string' || !data.authorization || !data.info)
      throw createError({ statusCode: 502, statusMessage: 'Invalid login response' })
    setCookie(event, sessionCookie, data.authorization, {
      httpOnly: true, secure: getRequestURL(event).protocol === 'https:', sameSite: 'lax', path: '/',
    })
    return { ...result, data: { info: data.info } }
  }
  return result
})
