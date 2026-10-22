import { ApiError, apiId } from '~/utils/api'
import { useComicRepository } from '~/services/comics'
import type { PaymentChapter } from '~/utils/paymentContinuation'

export function useChapterPurchase() {
  const { user, revision, isMember } = useAccount()
  const api = useApi()
  const repository = useComicRepository()
  const coordinator = useNuxtApp().$chapterPurchases
  const route = useRoute()
  let active = true
  onBeforeUnmount(() => {
    active = false
  })
  return {
    purchase(target: PaymentChapter) {
      if (!import.meta.client || !user.value) return Promise.reject(new ApiError('Please sign in to continue.', -401))
      const userId = String(user.value.id)
      const version = revision.value
      const origin = route.fullPath
      return coordinator.purchase(target, {
        userId,
        current: () => active && origin === route.fullPath && userId === String(user.value?.id) && version === revision.value,
        isMember: () => isMember.value,
        // Access storage inside these methods so denied storage is handled by
        // the coordinator before a potentially chargeable request is made.
        storage: {
          getItem: key => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
          removeItem: key => localStorage.removeItem(key),
        },
        read: value => repository.chapterById(value.chapterId, value.position),
        buy: value => api('/api/comics/chapter/buy', { method: 'POST', body: { chapterId: apiId(value.chapterId) } }),
        lock: navigator.locks
          ? async (key, run) => await navigator.locks.request(key, run)
          : async () => { throw new ApiError('Secure purchase coordination is unavailable. Please reopen this page in a supported browser.') },
      })
    },
  }
}
