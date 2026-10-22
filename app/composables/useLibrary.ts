import type { Comic, ReadingProgress, ReadingPosition } from '~/types/comic'
import { LIBRARY_KEY, parseLibrary, readingComicSnapshot, completeHistoryComic } from '~/utils/library'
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
  const history = useState<Record<string, ReadingProgress>>('library-history', () => ({}))
  const loaded = useState('library-loaded', () => false)
  const storageAvailable = useState('library-storage', () => true)
  function sync() {
    if (!import.meta.client) return
    try {
      const saved = parseLibrary(localStorage.getItem(LIBRARY_KEY))
      if (mock) favorites.value = saved.favorites
      history.value = saved.history
      storageAvailable.value = true
    }
    catch {
      storageAvailable.value = false
    }
    loaded.value = true
  }
  function persist() {
    if (!import.meta.client) return
    try {
      localStorage.setItem(
        LIBRARY_KEY,
        JSON.stringify({ favorites: favorites.value, history: history.value }),
      )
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
    persist()
  }
  function markRead(id: string, chapter: number, position?: ReadingPosition, comic?: Comic) {
    if (!Number.isSafeInteger(chapter) || chapter < 1) return
    if (storageAvailable.value) sync()
    const previous = history.value[id]
    const savedPosition = position ?? (previous?.chapter === chapter ? previous.position : undefined)
    const savedComic = comic ? readingComicSnapshot(comic) : previous?.comic
    history.value = { ...history.value, [id]: {
      chapter, updatedAt: new Date().toISOString(),
      ...(savedPosition ? { position: savedPosition } : {}),
      ...(savedComic ? { comic: savedComic } : {}),
    } }
    persist()
  }
  function cacheHistoryComic(id: string, updatedAt: string, comic: Comic) {
    if (storageAvailable.value) sync()
    const next = completeHistoryComic(history.value, id, updatedAt, comic)
    if (next === history.value) return
    history.value = next
    persist()
  }
  function removeHistory(ids: string[]) {
    error.value = ''
    if (storageAvailable.value) sync()
    const previous = history.value
    const selected = new Set(ids)
    history.value = Object.fromEntries(Object.entries(previous).filter(([id]) => !selected.has(id)))
    if (persist()) return true
    history.value = previous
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
          if (!persist()) throw new Error('Could not update your library.')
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
  return { favorites, history, loaded, storageAvailable, toggle, markRead, cacheHistoryComic, removeHistory, removeCollected, sync, saving, error, hydrateCollected, collectionVersion }
}
