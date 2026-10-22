import { proxyBackend } from '../../utils/backendProxy'
import { googleNonceCookie, verifyGoogleCredential } from '../../utils/googleAuth'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (getHeader(event, 'origin') !== getRequestURL(event).origin)
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  const config = useRuntimeConfig(event)
  const body = await readBody(event)
  let profile: Awaited<ReturnType<typeof verifyGoogleCredential>>
  try {
    profile = await verifyGoogleCredential(body?.accessToken, config.public.googleClientId, getCookie(event, googleNonceCookie), body?.nonce)
  }
  catch {
    throw createError({ statusCode: 401, statusMessage: 'Google sign-in failed. Please try again.' })
  }
  deleteCookie(event, googleNonceCookie, { path: '/' })
  return proxyBackend(event, 'api/user/register', profile)
})
