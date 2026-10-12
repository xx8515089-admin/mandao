export const languageOptions = [
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch' },
  { value: 'es', label: 'Español' },
  { value: 'ja', label: '日本語' },
  { value: 'pt-BR', label: 'Português do Brasil' },
  { value: 'fr', label: 'Français' },
] as const
export type Locale = (typeof languageOptions)[number]['value']
export const localeTags: Record<Locale, string> = {
  'en': 'en-US',
  'de': 'de-DE',
  'es': 'es-ES',
  'ja': 'ja-JP',
  'pt-BR': 'pt-BR',
  'fr': 'fr-FR',
}
export const isLocale = (value: unknown): value is Locale =>
  languageOptions.some(item => item.value === value)
