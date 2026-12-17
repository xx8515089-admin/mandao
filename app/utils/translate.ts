import en from '../locales/en.json'
import type { Locale } from '../locales/messages'

export type TranslationCatalog = Record<string, string>
export const englishCatalog: TranslationCatalog = en

const loaders = {
  'de': () => import('../locales/de.json'),
  'es': () => import('../locales/es.json'),
  'ja': () => import('../locales/ja.json'),
  'pt-BR': () => import('../locales/pt-BR.json'),
  'fr': () => import('../locales/fr.json'),
}
export async function loadCatalog(locale: Locale): Promise<TranslationCatalog> {
  return locale === 'en' ? englishCatalog : (await loaders[locale]()).default
}

export function translate(locale: Locale, catalog: TranslationCatalog, value: unknown): string {
  if (value == null) return ''
  const text = String(value)
  if (Object.hasOwn(catalog, text)) return catalog[text]!
  // Composed labels preserve content names and localize only interface fragments.
  for (const separator of [' · ', ' / ']) {
    if (text.includes(separator))
      return text
        .split(separator)
        .map(part => translate(locale, catalog, part))
        .join(separator)
  }
  const prefix = text.match(/^(View |Unsave |Save |Ch\. |All )(.*)$/s)
  if (prefix) {
    if (prefix[1] === 'Ch. ' && locale === 'ja') return `第${prefix[2]}話`
    return translate(locale, catalog, prefix[1]!.trim()) + ' ' + prefix[2]
  }
  if (text.startsWith('· ')) return '· ' + translate(locale, catalog, text.slice(2))
  if (text === '— Ch.') return '— ' + translate(locale, catalog, 'Ch.')
  if (text.startsWith('“') && text.endsWith('”'))
    return locale === 'ja' ? `「${text.slice(1, -1)}」` : text
  return text
}
