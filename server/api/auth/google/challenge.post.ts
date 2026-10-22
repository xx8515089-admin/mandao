import { randomBytes } from 'node:crypto'
import { googleNonceCookie } from '../../../utils/googleAuth'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (getHeader(event, 'origin') !== getRequestURL(event).origin)
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  if (!useRuntimeConfig(event).public.googleClientId)
    throw createError({ statusCode: 503, statusMessage: 'Google sign-in is not configured.' })
  const nonce = randomBytes(32).toString('base64url')
  setCookie(event, googleNonceCookie, nonce, {
    httpOnly: true, secure: getRequestURL(event).protocol === 'https:', sameSite: 'strict', path: '/', maxAge: 600,
  })
  return { nonce }
})
