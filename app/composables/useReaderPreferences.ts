export function useReaderPreferences() {
  const options = { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' as const, path: '/' }
  const theme = useCookie<string>('mando-reader-theme', { ...options, default: () => 'dark' })
  const width = useCookie<string>('mando-reader-width', { ...options, default: () => 'standard' })
  const dark = computed({
    get: () => theme.value !== 'light',
    set: (value: boolean) => {
      theme.value = value ? 'dark' : 'light'
    },
  })
  const wide = computed({
    get: () => width.value === 'wide',
    set: (value: boolean) => {
      width.value = value ? 'wide' : 'standard'
    },
  })
  return { dark, wide }
}
