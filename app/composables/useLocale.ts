import { isLocale, localeTags, type Locale } from '~/locales/messages'
import { translate } from '~/utils/translate'

export function createAppLocale() {
  const saved = useCookie<string>('mando-language', {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/',
  })
  const locale = useState<Locale>('mando-locale', () =>
    isLocale(saved.value) ? saved.value : 'en',
  )
  const localeTag = computed(() => localeTags[locale.value])
  function setLocale(value: string) {
    if (!isLocale(value)) return
    locale.value = value
    saved.value = value
  }
  const t = (value: unknown): string => translate(locale.value, value)
  const date = (
    value: string,
    options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' },
  ) =>
    !value || Number.isNaN(new Date(value.replace(' ', 'T')).getTime())
      ? '—'
      : new Intl.DateTimeFormat(localeTag.value, {
          timeZone: /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'UTC' : undefined,
          ...options,
        }).format(new Date(value))
  const money = (value: number, currency = 'USD') =>
    new Intl.NumberFormat(localeTag.value, { style: 'currency', currency }).format(value)
  const number = (value: number) =>
    new Intl.NumberFormat(localeTag.value, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)
  return { locale, localeTag, setLocale, t, date, money, number }
}

export function useLocale() {
  return useNuxtApp().$appLocale
}
