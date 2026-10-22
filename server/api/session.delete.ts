import { sessionCookie } from '../utils/backend'
import { sessionIdentity } from '../utils/sessionIdentity'

export default defineEventHandler((event) => {
  const origin = getHeader(event, 'origin')
  if (origin && origin !== getRequestURL(event).origin)
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const token = getCookie(event, sessionCookie)
  const expectedSession = getHeader(event, 'x-mando-session')
  if ((token || expectedSession !== undefined) && expectedSession !== sessionIdentity(token))
    return { code: -409, message: 'Your account changed. Please sign in again.', data: null, requestRejected: true }
  if (token) deleteCookie(event, sessionCookie, { path: '/' })
  return { authenticated: false, sessionKey: null }
})
