import { sessionCookie } from '../utils/backend'

export default defineEventHandler((event) => {
  const origin = getHeader(event, 'origin')
  if (origin && origin !== getRequestURL(event).origin)
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  deleteCookie(event, sessionCookie, { path: '/' })
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { authenticated: false }
})
