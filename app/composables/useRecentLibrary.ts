import { useComicRepository } from '~/services/comics'
import type { Comic } from '~/types/comic'

export async function useRecentLibrary() {
  const { history } = useLibrary()
  const { locale } = useLocale()
  const { revision } = useAccount()
  const repo = useComicRepository()
  const page = ref(1)
  const ids = computed(() => Object.keys(history.value).filter(id => repo.isMock || /^\d+$/.test(id)).sort((a, b) => history.value[b]!.updatedAt.localeCompare(history.value[a]!.updatedAt)))
  const result = await useAsyncData('recent-library-comics', async () => {
    const results = await Promise.allSettled(ids.value.slice((page.value - 1) * 21, page.value * 21).map(id => repo.get(id)))
    const list: Comic[] = []
    let unavailable = 0
    for (const item of results) {
      if (item.status === 'fulfilled') list.push(item.value)
      else unavailable++
    }
    if (results.length && unavailable === results.length) throw new Error('Reading history is unavailable. Please try again.')
    return { list, unavailable }
  }, { watch: [ids, locale, revision, page] })
  return { ...result, page, total: computed(() => ids.value.length) }
}
