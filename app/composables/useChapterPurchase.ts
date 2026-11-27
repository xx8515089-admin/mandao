import { ApiError, apiId } from '~/utils/api'
import { useComicRepository } from '~/services/comics'
import { chapterPurchaseReceipts } from '~/utils/chapterPurchaseReceipts'
import type { PaymentChapter } from '~/utils/paymentContinuation'

export function useChapterPurchase() {
  const { user, revision, isMember, refresh: refreshAccount } = useAccount()
  const api = useApi()
  const repository = useComicRepository()
  const coordinator = useNuxtApp().$chapterPurchases
  const route = useRoute()
  const confirmed = useState<{ owner: string, revision: number, chapters: Record<string, true> } | null>('chapter-purchases-confirmed', () => null)
  function confirmedFor(owner: string, version: number) {
    return confirmed.value?.owner === owner && confirmed.value.revision === version ? confirmed.value.chapters : undefined
  }
  let active = true
  onBeforeUnmount(() => {
    active = false
  })
  return {
    hasConfirmedPurchase: (chapterId: string) => !!user.value && confirmedFor(String(user.value.id), revision.value)?.[chapterId] === true,
    purchase(target: PaymentChapter) {
      if (!import.meta.client || !user.value) return Promise.reject(new ApiError('Please sign in to continue.', -401))
      const locks = navigator.locks
      const database = window.indexedDB
      if (!database && !locks) return Promise.reject(new ApiError('This browser cannot safely process chapter purchases. Try another browser.'))
      const userId = String(user.value.id)
      const version = revision.value
      const origin = route.fullPath
      return coordinator.purchase(target, {
        userId,
        current: () => active && origin === route.fullPath && userId === String(user.value?.id) && version === revision.value,
        isMember: () => isMember.value,
        // Access storage inside these methods so denied storage is handled by
        // the coordinator before a potentially chargeable request is made.
        storage: database
          ? chapterPurchaseReceipts(database, key => localStorage.getItem(key))
          : {
              getItem: key => localStorage.getItem(key),
              setItem: (key, value) => localStorage.setItem(key, value),
              removeItem: key => localStorage.removeItem(key),
            },
        read: value => repository.chapterById(value.chapterId, value.position),
        buy: value => api('/api/comics/chapter/buy', { method: 'POST', body: { chapterId: apiId(value.chapterId) } }),
        onConfirmed: (individuallyPurchased) => {
          if (userId !== String(user.value?.id) || version !== revision.value) return
          if (individuallyPurchased) {
            confirmed.value = { owner: userId, revision: version, chapters: { ...confirmedFor(userId, version), [target.chapterId]: true } }
          }
          void refreshAccount().catch(() => {})
        },
        lock: locks ? async (key, run) => await locks.request(key, run) : undefined,
      })
    },
  }
}
