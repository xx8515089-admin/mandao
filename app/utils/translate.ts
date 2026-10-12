import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import ja from '../locales/ja.json'
import pt from '../locales/pt-BR.json'
import fr from '../locales/fr.json'
import type { Locale } from '../locales/messages'

export const catalogs: Record<Locale, Record<string, string>> = { en, de, es, ja, 'pt-BR': pt, fr }
export function translate(locale: Locale, value: unknown): string {
  if (value == null) return ''
  const text = String(value)
  const catalog = catalogs[locale] || catalogs.en
  if (Object.hasOwn(catalog, text)) return catalog[text]!
  // Composed labels preserve content names and localize only interface fragments.
  for (const separator of [' · ', ' / ']) {
    if (text.includes(separator))
      return text
        .split(separator)
        .map(part => translate(locale, part))
        .join(separator)
  }
  const prefix = text.match(/^(View |Unsave |Save |Ch\. |All )(.*)$/s)
  if (prefix) {
    if (prefix[1] === 'Ch. ' && locale === 'ja') return `第${prefix[2]}話`
    return translate(locale, prefix[1]!.trim()) + ' ' + prefix[2]
  }
  if (text.startsWith('· ')) return '· ' + translate(locale, text.slice(2))
  if (text === '— Ch.') return '— ' + translate(locale, 'Ch.')
  if (text.startsWith('“') && text.endsWith('”'))
    return locale === 'ja' ? `「${text.slice(1, -1)}」` : text
  return text
}
