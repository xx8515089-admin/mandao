import type { H3Event } from 'h3'
import { backendRoutes, sessionBoundMutations, sessionCookie } from './backend'
import { sessionIdentity } from './sessionIdentity'
import { BackendResponseConfigurationError, decodeBackendResponse } from './backendResponse'
import type { verifyGoogleCredential } from './googleAuth'
import { entryValue } from '../../shared/entryAttribution'
import { isVisitDetail, validGuestUuid } from '../../shared/guestVisit'

export async function proxyBackend(event: H3Event, path: string, googleProfile?: Awaited<ReturnType<typeof verifyGoogleCredential>>) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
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
  let businessChannel = entryValue(query.mandoChannel) || config.channelId
  const language = String(query.comics_language || 'en')
  const token = getCookie(event, sessionCookie)
  const expectedSession = getHeader(event, 'x-mando-session')
  // A catalog request can claim the first-subscription offer when discounts is set.
  const offerCatalog = path === 'api/config/goods' || path === 'payment/subscription/price/list'
  const claimsOffer = offerCatalog && query.discounts != null && query.discounts !== '0'
  const sessionBound = claimsOffer || sessionBoundMutations.has(path)
  if (sessionBound && !token) return { code: -401, message: 'Please sign in to continue.', data: null }
  // Cookies are shared between tabs, while the displayed account is not.
  // Refuse an old page's action before forwarding it as the new cookie owner.
  if (path !== 'api/user/register' && (expectedSession !== undefined || sessionBound) && expectedSession !== sessionIdentity(token))
    return { code: -409, message: 'Your account changed. Please sign in again.', data: null, requestRejected: true }
  const headers: Record<string, string> = {
    'X-Package-Name': config.packageName,
    'device': 'web',
    'R-18': query.mandoContentMode === '1' || (query.mandoContentMode !== '0' && getCookie(event, 'mando-nsfw') === 'true') ? '1' : '0',
  }
  if (token) headers.Authorization = token
  if (isVisitDetail('/' + path) || path === 'api/user/register') {
    const uuid = getHeader(event, 'x-uuid')
    if (validGuestUuid(uuid)) headers['X-UUID'] = uuid
  }
  if (config.channelId) {
    headers['X-Channel-Id'] = config.channelId
    headers.channelId = config.channelId
  }
  const input = event.method === 'POST' ? await readBody(event) : undefined
  const body: Record<string, unknown> | undefined = googleProfile ? { ...googleProfile } : input
  if (path === 'api/user/register') {
    // Google profiles can only be supplied internally by the verified auth route.
    if (!googleProfile && (!body || body.type !== 'email'))
      throw createError({ statusCode: 400, statusMessage: 'Unsupported sign-in provider' })
    if (body) {
      if (headers['X-UUID']) body.uuid = headers['X-UUID']
      // Only attribution fields are copied from the browser for a verified Google login.
      for (const field of ['channelId', 'click_id', 'pixel_id']) {
        body[field] = entryValue(input?.[field])
      }
      businessChannel = entryValue(body.channelId) || config.channelId
    }
  }
  // App JSON fields override Query values upstream. Keep the configured product
  // context consistent even when callers send those fields in a request body.
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    if (path !== 'api/user/register') delete body.channelId
    delete body.channel_id
    delete body.device
    delete body.comics_language
    delete body.comicsLanguage
    delete body.r18
    delete body.r_18
  }
  const url = new URL(`${config.backendBase.replace(/\/$/, '')}/${path}`)
  for (const [key, value] of Object.entries(query)) {
    if (path === 'api/user/register' && !['comics_language'].includes(key)) continue
    if (['channelId', 'channel_id', 'mandoChannel', 'mandoContentMode', 'device', 'comics_language', 'comicsLanguage', 'r18', 'r_18'].includes(key) || value == null) continue
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(item))
  }
  url.searchParams.set('comics_language', ['en', 'de', 'fr', 'ja', 'es', 'pt'].includes(language) ? language : 'en')
  if (businessChannel) url.searchParams.set('channelId', businessChannel)
  let payload: unknown
  try {
    payload = await $fetch<unknown>(url.href, {
      method: event.method as 'GET' | 'POST', headers, body, timeout: 15000, retry: 0,
    })
  }
  catch {
    // Do not expose upstream URLs, authorization headers or request bodies in errors.
    throw createError({ statusCode: 502, statusMessage: 'Backend service unavailable' })
  }
  let result: Record<string, unknown>
  try {
    result = decodeBackendResponse(payload, config.backendEncryptionKey, config.backendEncryptionIv)
  }
  catch (error) {
    if (error instanceof BackendResponseConfigurationError)
      throw createError({ statusCode: 503, statusMessage: 'Backend response decryption is not configured' })
    throw createError({ statusCode: 502, statusMessage: 'Invalid backend response' })
  }
  // Only this proxy can assert that a mutation was never sent upstream.
  delete result.requestRejected
  // A delayed rejection may belong to the session that existed before a new
  // login. Deleting this shared cookie would also erase that newer session.
  // The client clears account state only for its current account revision;
  // the backend continues rejecting the expired token until login replaces it.
  if (result.code === 500) return { code: 500, message: 'Service temporarily unavailable. Please try again later.', data: null }
  if (path === 'api/user/register' && result.code === 0) {
    const data = result.data as { authorization?: string, Authorization?: string, info?: Record<string, unknown> } | undefined
    const authorization = data?.authorization || data?.Authorization
    if (typeof authorization !== 'string' || !authorization || !data?.info || typeof data.info !== 'object')
      throw createError({ statusCode: 502, statusMessage: 'Invalid login response' })
    setCookie(event, sessionCookie, authorization, {
      httpOnly: true, secure: getRequestURL(event).protocol === 'https:', sameSite: 'lax', path: '/',
    })
    const { authorization: _token, Authorization: _legacyToken, ...info } = data.info
    return { ...result, data: { info, sessionKey: sessionIdentity(authorization) } }
  }
  return result
}
