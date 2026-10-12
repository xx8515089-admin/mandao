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
  function setAppearance(value: string) {
    if (!['dark', 'light', 'system'].includes(value)) return
    appearance.value = value
    savedAppearance.value = value
  }
  function toggleUnlock() {
    automaticUnlock.value = !automaticUnlock.value
    savedUnlock.value = automaticUnlock.value ? 'on' : 'off'
  }
  return { appearance, automaticUnlock, setAppearance, toggleUnlock }
}
