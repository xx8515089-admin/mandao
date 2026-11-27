import type { HomePageSnapshot } from '~/types/home'

const storagePrefix = 'mando-home-v1:'
const maxContexts = 8

export function useHomeCache() {
  const warmed = useCookie<boolean>('mando-home-cache', { maxAge: 60 * 60 * 24 * 30, sameSite: 'lax', default: () => false })
  const snapshots = useState<Record<string, HomePageSnapshot>>('home-page-snapshots', () => ({}))

  function restore(context: string) {
    if (!import.meta.client || snapshots.value[context]?.home) return
    try {
      const saved = JSON.parse(localStorage.getItem(storagePrefix + context) || 'null') as HomePageSnapshot | null
      if (saved?.context !== context || !Array.isArray(saved.home?.groups) || !Array.isArray(saved.home.community)) return
      snapshots.value[context] = { ...saved, ...snapshots.value[context] }
    }
    catch { /* Corrupt or unavailable storage falls back to the network. */ }
  }

  function save(context: string, changes: Partial<Omit<HomePageSnapshot, 'context'>>) {
    if (changes.home?.notice && snapshots.value[context]?.home && !snapshots.value[context].home.notice) return
    const snapshot = { ...snapshots.value[context], ...changes, context }
    snapshots.value[context] = snapshot
    if (!import.meta.client || !snapshot.home || snapshot.home.notice) return
    try {
      const recentKey = storagePrefix + 'recent'
      const key = storagePrefix + context
      const previous: unknown = JSON.parse(localStorage.getItem(recentKey) || '[]')
      const recent = Array.isArray(previous)
        ? previous.filter((item): item is string => typeof item === 'string' && item.startsWith(storagePrefix + '[') && item !== key)
        : []
      for (const expired of recent.slice(maxContexts - 1)) {
        localStorage.removeItem(expired)
        Reflect.deleteProperty(snapshots.value, expired.slice(storagePrefix.length))
      }
      localStorage.setItem(key, JSON.stringify(snapshot, (field, value) =>
        field === 'collected' || field === 'chapterList' ? undefined : value,
      ))
      localStorage.setItem(recentKey, JSON.stringify([key, ...recent.slice(0, maxContexts - 1)]))
      warmed.value = true
    }
    catch { /* The current page can still use the in-memory snapshot. */ }
  }

  return { warmed, snapshots, restore, save }
}
