import type { Comic } from '~/types/comic'
import { useComicRepository } from '~/services/comics'

// Shared by the reader and its chapter sheet. Fetch the full directory only
// when it is needed, and reuse details already loaded for this account/locale.
export function useReaderComic(id: string) {
  const repo = useComicRepository()
  const { context } = useComicPreview()
  const key = computed(() => `reader-comic-${context.value}-${id}`)
  const request = useAsyncData<{ key: string, comic: Comic }>(key, async () => {
    const requestKey = key.value
    return { key: requestKey, comic: await repo.get(id) }
  }, {
    immediate: false,
    lazy: true,
    getCachedData: (cacheKey, nuxt, cause) => {
      if (cause.cause !== 'initial') return undefined
      const reader = nuxt.payload.data[cacheKey]
      if (reader?.key === cacheKey) return reader
      const detailKey = `comic-${context.value}-${id}`
      const detail = nuxt.payload.data[detailKey]
      return detail?.key === detailKey ? { key: cacheKey, comic: detail.comic } : undefined
    },
  })
  // A reactive async-data key can briefly retain the previous account's value.
  // Never expose that value as permissions for the newly signed-in account.
  const data = computed(() => request.data.value?.key === key.value ? request.data.value.comic : undefined)
  async function ensure() {
    // Nuxt can retain the previous account's data while its new key loads.
    // Access decisions must wait for that in-flight directory, not use it.
    if (!data.value || request.status.value === 'pending') await request.execute({ dedupe: 'defer' })
    if (request.error.value || !data.value) {
      throw request.error.value || createError({ statusCode: 404, statusMessage: 'Not Found' })
    }
    return data.value
  }
  return { ...request, data, ensure, context }
}
