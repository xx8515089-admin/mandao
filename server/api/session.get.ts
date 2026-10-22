import { sessionCookie } from '../utils/backend'
import { sessionIdentity } from '../utils/sessionIdentity'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const token = getCookie(event, sessionCookie)
  return { authenticated: Boolean(token), sessionKey: sessionIdentity(token) }
})
