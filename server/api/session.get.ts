import { sessionCookie } from '../utils/backend'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { authenticated: Boolean(getCookie(event, sessionCookie)) }
})
