import type { Comic, ReadingProgress, ReadingPosition } from '~/types/comic'
import { LIBRARY_KEY, historyStorageKey, readModeHistory, parseLibrary, readingComicSnapshot, completeHistoryComic } from '~/utils/library'
import { apiId } from '~/utils/api'
import { createFavoriteState, hydrateFavorite, mutateFavorite, removeFavorites } from '~/utils/favorites'

export function useLibrary() {
  const api = useApi()
  const { loggedIn, revision } = useAccount()
  const { openSheet } = useSheet()
  const mock = String(useRuntimeConfig().public.useMock) === 'true'
  const error = ref('')
  const favoriteState = useState('library-favorite-state', createFavoriteState)
  const favoriteAccount = useState('library-favorite-account', () => revision.value)
  const favorites = computed({
    get: () => favoriteState.value.ids,
    set: (value) => { favoriteState.value.ids = value },
  })
  const saving = computed(() => favoriteState.value.pending.length > 0)
  const collectionVersion = computed(() => favoriteState.value.version)
  function hydrateCollected(id: string, collected: boolean) {
    if (!mock) hydrateFavorite(favoriteState.value, id, collected)
  }
  const { $entry, $nsfwEnabled } = useNuxtApp()
  const historyKey = computed(() => historyStorageKey($nsfwEnabled.value === true))
  function historyRoute(path: string) {
    const channelId = $entry.effectiveChannel.value
    return channelId ? `${path}?channelId=${encodeURIComponent(channelId)}` : path
  }
  function resumeRoute(id: string, chapter: number | null) {
    return historyRoute(`/read/${encodeURIComponent(id)}/${chapter}`)
  }
  const histories = useState<Record<string, Record<string, ReadingProgress>>>('library-histories', () => ({}))
  const history = computed(() => histories.value[historyKey.value] || {})
  const loaded = useState('library-loaded', () => false)
  const storageAvailable = useState('library-storage', () => true)
  function sync(key: string = historyKey.value) {
    if (!import.meta.client) return
    try {
      if (mock) favorites.value = parseLibrary(localStorage.getItem(LIBRARY_KEY)).favorites
      histories.value[key] = readModeHistory(localStorage, key === historyStorageKey(true))
      storageAvailable.value = true
    }
    catch {
      storageAvailable.value = false
    }
    loaded.value = true
  }
  function persist(key: string, favoritesOnly = false) {
    if (!import.meta.client) return
    try {
      const data = key === LIBRARY_KEY ? parseLibrary(localStorage.getItem(key)) : { history: {} }
      if (favoritesOnly && 'favorites' in data) data.favorites = favorites.value
      else data.history = histories.value[key] || {}
      localStorage.setItem(key, JSON.stringify(data))
      storageAvailable.value = true
      return true
    }
    catch {
      storageAvailable.value = false
      return false
    }
  }
  onMounted(() => {
    if (!loaded.value) sync()
  })
  watch(revision, () => {
    if (!mock && favoriteAccount.value !== revision.value) {
      favoriteAccount.value = revision.value
      favoriteState.value = createFavoriteState()
    }
    error.value = ''
  }, { flush: 'sync' })
  async function toggle(id: string) {
    if (saving.value) return
    if (!mock) {
      if (!loggedIn.value) {
        openSheet('login')
        return
      }
      error.value = ''
      const state = favoriteState.value
      const account = revision.value
      const isCurrent = () => favoriteState.value === state && revision.value === account
      try {
        await mutateFavorite(state, id, removing => api(`/api/comics/collect/${removing ? 'del' : 'save'}`, {
          method: 'POST', body: { comicsId: removing ? [apiId(id)] : apiId(id) },
        }), isCurrent)
      }
      catch (cause) {
        if (isCurrent()) error.value = cause instanceof Error ? cause.message : 'Could not update your library.'
      }
      return
    }
    if (storageAvailable.value) sync()
    favorites.value = favorites.value.includes(id)
      ? favorites.value.filter(item => item !== id)
      : [...favorites.value, id]
    persist(LIBRARY_KEY, true)
  }
  function markRead(id: string, chapter: number, position?: ReadingPosition, comic?: Comic, key = historyKey.value) {
    if (!Number.isSafeInteger(chapter) || chapter < 1) return
    if (storageAvailable.value) sync(key)
    const entries = histories.value[key] || {}
    const previous = entries[id]
    const savedPosition = position ?? (previous?.chapter === chapter ? previous.position : undefined)
    const savedComic = comic ? readingComicSnapshot(comic) : previous?.comic
    histories.value[key] = { ...entries, [id]: {
      chapter, updatedAt: new Date().toISOString(),
      ...(savedPosition ? { position: savedPosition } : {}),
      ...(savedComic ? { comic: savedComic } : {}),
    } }
    persist(key)
  }
  function cacheHistoryComic(id: string, updatedAt: string, comic: Comic) {
    if (storageAvailable.value) sync()
    const next = completeHistoryComic(history.value, id, updatedAt, comic)
    if (next === history.value) return
    histories.value[historyKey.value] = next
    persist(historyKey.value)
  }
  function removeHistory(ids: string[]) {
    error.value = ''
    if (storageAvailable.value) sync()
    const previous = history.value
    const selected = new Set(ids)
    histories.value[historyKey.value] = Object.fromEntries(Object.entries(previous).filter(([id]) => !selected.has(id)))
    if (persist(historyKey.value)) return true
    histories.value[historyKey.value] = previous
    error.value = 'Could not delete reading history. Please try again.'
    return false
  }
  async function removeCollected(ids: string[]) {
    if (saving.value) return false
    error.value = ''
    if (!mock && !loggedIn.value) {
      openSheet('login')
      return false
    }
    const state = favoriteState.value
    const account = revision.value
    const isCurrent = () => favoriteState.value === state && revision.value === account
    try {
      await removeFavorites(state, ids, async (selected) => {
        if (mock) {
          if (!persist(LIBRARY_KEY, true)) throw new Error('Could not update your library.')
        }
        else await api('/api/comics/collect/del', { method: 'POST', body: { comicsId: selected.map(apiId) } })
      }, isCurrent)
      return isCurrent()
    }
    catch (cause) {
      if (isCurrent()) error.value = cause instanceof Error ? cause.message : 'Could not update your library.'
      return false
    }
  }
  return { favorites, history, historyKey, historyRoute, resumeRoute, loaded, storageAvailable, toggle, markRead, cacheHistoryComic, removeHistory, removeCollected, sync, saving, error, hydrateCollected, collectionVersion }
}
