import type { ReadingProgress } from '~/types/comic'
import { LIBRARY_KEY, parseLibrary } from '~/utils/library'
import { apiId } from '~/utils/api'

export function useLibrary() {
  const api = useApi()
  const { loggedIn, revision } = useAccount()
  const { openSheet } = useSheet()
  const mock = String(useRuntimeConfig().public.useMock) === 'true'
  const saving = ref(false)
  const error = ref('')
  const favorites = useState<string[]>('library-favorites', () => [])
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
    }
    catch {
      storageAvailable.value = false
    }
  }
  onMounted(() => {
    if (!loaded.value) sync()
  })
  watch(revision, () => {
    if (!mock) favorites.value = []
  })
  async function toggle(id: string) {
    if (saving.value) return
    if (!mock) {
      if (!loggedIn.value) {
        openSheet('login')
        return
      }
      saving.value = true
      error.value = ''
      try {
        const removing = favorites.value.includes(id)
        await api(`/api/comics/collect/${removing ? 'del' : 'save'}`, { method: 'POST', body: { comicsId: removing ? [apiId(id)] : apiId(id) } })
        favorites.value = favorites.value.includes(id) ? favorites.value.filter(item => item !== id) : [...favorites.value, id]
      }
      catch (cause) { error.value = cause instanceof Error ? cause.message : 'Could not update your library.' }
      finally { saving.value = false }
      return
    }
    if (storageAvailable.value) sync()
    favorites.value = favorites.value.includes(id)
      ? favorites.value.filter(item => item !== id)
      : [...favorites.value, id]
    persist()
  }
  function markRead(id: string, chapter: number) {
    if (!Number.isSafeInteger(chapter) || chapter < 1) return
    if (storageAvailable.value) sync()
    history.value = { ...history.value, [id]: { chapter, updatedAt: new Date().toISOString() } }
    persist()
  }
  return { favorites, history, storageAvailable, toggle, markRead, sync, saving, error }
}
