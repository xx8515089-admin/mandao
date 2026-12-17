import { validGuestUuid } from '~~/shared/guestVisit'

export default defineNuxtPlugin(() => {
  const key = 'comic_guest_uuid'
  // A first-party cookie also identifies the very first server-rendered request.
  const cookie = useCookie<string | null>(key, {
    path: '/', sameSite: 'lax', maxAge: 365 * 24 * 60 * 60,
  })
  if (import.meta.client) {
    try {
      const saved = localStorage.getItem(key)
      if (validGuestUuid(cookie.value)) localStorage.setItem(key, cookie.value)
      else if (validGuestUuid(saved)) cookie.value = saved
    }
    catch { /* Cookie storage remains available when local storage is blocked. */ }
  }
  function guestUuid() {
    if (!validGuestUuid(cookie.value)) {
      cookie.value = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
      if (import.meta.client) {
        try {
          localStorage.setItem(key, cookie.value)
        }
        catch { /* Keep using the cookie for this browser. */ }
      }
    }
    return cookie.value
  }
  return { provide: { guestUuid } }
})
