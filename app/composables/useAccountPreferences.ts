export function useAccountPreferences() {
  const options = { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' as const, path: '/' }
  const savedAppearance = useCookie<string>('mando-appearance', {
    ...options,
    default: () => 'dark',
  })
  const savedUnlock = useCookie<string>('mando-auto-unlock', { ...options, default: () => 'off' })
  const appearance = useState('account-appearance', () =>
    ['light', 'system'].includes(savedAppearance.value) ? savedAppearance.value : 'dark',
  )
  const automaticUnlock = useState('account-auto-unlock', () => savedUnlock.value === 'on')
  const unlockRestored = useState('account-auto-unlock-restored', () => false)
  if (import.meta.client && !unlockRestored.value) {
    unlockRestored.value = true
    try {
      const stored = localStorage.getItem('mando-auto-unlock')
      if (stored === 'on' || stored === 'off') {
        automaticUnlock.value = stored === 'on'
        savedUnlock.value = stored
      }
      else localStorage.setItem('mando-auto-unlock', automaticUnlock.value ? 'on' : 'off')
    }
    catch { /* The cookie still persists the preference when storage is unavailable. */ }
  }
  function setAppearance(value: string) {
    if (!['dark', 'light', 'system'].includes(value)) return
    appearance.value = value
    savedAppearance.value = value
  }
  function toggleUnlock() {
    automaticUnlock.value = !automaticUnlock.value
    savedUnlock.value = automaticUnlock.value ? 'on' : 'off'
    if (import.meta.client) {
      try {
        localStorage.setItem('mando-auto-unlock', savedUnlock.value)
      }
      catch { /* Keep the shared state and cookie usable in restricted browsers. */ }
    }
  }
  return { appearance, automaticUnlock, setAppearance, toggleUnlock }
}
