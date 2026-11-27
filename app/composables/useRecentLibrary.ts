import { useComicRepository } from '~/services/comics'
import { readingHistoryComic } from '~/utils/library'

export function useRecentLibrary() {
  const { history, historyKey, loaded, cacheHistoryComic } = useLibrary()
  const { locale } = useLocale()
  const { revision } = useAccount()
  const repo = useComicRepository()
  const page = ref(1)
  const metadata = useState<Record<string, 'pending' | 'failed'>>('history-metadata-requests', () => ({}))
  const context = computed(() => JSON.stringify([historyKey.value, locale.value, revision.value]))
  watch(historyKey, () => {
    page.value = 1
  }, { flush: 'sync' })
  const ids = computed(() => Object.keys(history.value).filter(id => repo.isMock || /^\d+$/.test(id)).sort((a, b) => history.value[b]!.updatedAt.localeCompare(history.value[a]!.updatedAt)))
  const visibleIds = computed(() => ids.value.slice((page.value - 1) * 21, page.value * 21))
  watch(() => ids.value.length, (total) => {
    page.value = Math.min(page.value, Math.max(1, Math.ceil(total / 21)))
  }, { flush: 'sync' })
  const data = computed(() => ({
    list: visibleIds.value.map(id => readingHistoryComic(id, history.value[id]!)),
    unavailable: visibleIds.value.filter(id => !history.value[id]?.comic && metadata.value[`${context.value}:${id}`] === 'failed').length,
  }))
  // Device storage determines readiness; background metadata never hides cards.
  const status = computed(() => loaded.value ? 'success' as const : 'pending' as const)
  const error = computed(() => data.value.unavailable ? new Error('Reading history is unavailable. Please try again.') : undefined)
  let generation = 0
  async function fillMissingMetadata() {
    const run = ++generation
    if (!import.meta.client || !loaded.value) return
    const requestedContext = context.value
    const missing = visibleIds.value.filter(id => !history.value[id]?.comic)
    async function worker() {
      while (run === generation && missing.length) {
        const id = missing.shift()!
        const key = `${requestedContext}:${id}`
        const progress = history.value[id]
        if (!progress || progress.comic || metadata.value[key]) continue
        metadata.value[key] = 'pending'
        try {
          const comic = await repo.get(id)
          if (!comic.title.trim()) throw new Error('Comic metadata is unavailable.')
          if (context.value === requestedContext) cacheHistoryComic(id, progress.updatedAt, comic)
          Reflect.deleteProperty(metadata.value, key)
        }
        catch {
          metadata.value[key] = 'failed'
        }
      }
    }
    // Enrich only legacy entries, with bounded concurrency and progressive updates.
    await Promise.all(Array.from({ length: Math.min(3, missing.length) }, worker))
  }
  function refresh() {
    for (const id of visibleIds.value) {
      const key = `${context.value}:${id}`
      if (metadata.value[key] === 'failed') Reflect.deleteProperty(metadata.value, key)
    }
    return fillMissingMetadata()
  }
  watch([() => visibleIds.value.join(','), loaded, context], () => {
    void fillMissingMetadata()
  }, { immediate: true })
  onBeforeUnmount(() => {
    generation++
  })
  return { data, error, refresh, status, page, total: computed(() => ids.value.length) }
}
