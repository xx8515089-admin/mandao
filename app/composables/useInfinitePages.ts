import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'

export interface CatalogPage<T> {
  list: T[]
  total: number
}

export function useInfinitePages<T extends { id: string }>(
  key: () => string,
  firstPage: () => (CatalogPage<T> & { key: string }) | undefined,
  loadPage: (page: number) => Promise<CatalogPage<T>>,
  pageSize: number,
) {
  const extra = shallowRef<T[]>([])
  const page = ref(1)
  const pending = ref(false)
  const error = shallowRef<unknown>()
  const latestTotal = ref<number>()
  const exhausted = ref(false)
  let generation = 0
  const first = computed(() => {
    const value = firstPage()
    return value?.key === key() ? value : undefined
  })
  const items = computed(() => [...new Map([...(first.value?.list || []), ...extra.value].map(item => [item.id, item])).values()])
  const total = computed(() => latestTotal.value ?? first.value?.total ?? 0)
  const hasMore = computed(() => !!first.value?.list.length && !exhausted.value && page.value * pageSize < total.value)

  watch(key, () => {
    generation++
    extra.value = []
    page.value = 1
    pending.value = false
    error.value = undefined
    latestTotal.value = undefined
    exhausted.value = false
  }, { flush: 'sync' })
  onScopeDispose(() => {
    generation++
  })

  async function loadMore() {
    if (pending.value || !hasMore.value) return
    const requestGeneration = generation
    const nextPage = page.value + 1
    pending.value = true
    error.value = undefined
    try {
      const result = await loadPage(nextPage)
      if (requestGeneration !== generation) return
      extra.value = [...new Map([...extra.value, ...result.list].map(item => [item.id, item])).values()]
      page.value = nextPage
      latestTotal.value = result.total
      exhausted.value = result.list.length === 0
    }
    catch (cause) {
      if (requestGeneration === generation) error.value = cause
    }
    finally {
      if (requestGeneration === generation) pending.value = false
    }
  }

  return { items, total, page, pending, error, hasMore, loadMore }
}
