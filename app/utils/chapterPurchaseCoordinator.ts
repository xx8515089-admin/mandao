import { ApiError, apiCode, purchaseRejected } from './api.ts'
import { paymentChapter, type PaymentChapter } from './paymentContinuation.ts'

interface Receipt {
  userId: string
  chapterId: string
  state: 'buying' | 'purchased'
}
export interface ChapterPurchaseResult<T> { chapter?: T, individuallyPurchased: boolean }
interface PurchaseActions<T> {
  userId: string
  current: () => boolean
  isMember: () => boolean
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  read: (target: PaymentChapter) => Promise<T>
  buy: (target: PaymentChapter) => Promise<unknown>
  lock?: (key: string, run: () => Promise<ChapterPurchaseResult<T>>) => Promise<ChapterPurchaseResult<T>>
}

// A receipt is a guard against a second charge, never a grant of reading access.
// Only the server chapter endpoint may confirm access after an uncertain purchase.
export function createChapterPurchaseCoordinator<T>() {
  const requests = new Map<string, Promise<ChapterPurchaseResult<T>>>()
  return {
    purchase(input: PaymentChapter, actions: PurchaseActions<T>): Promise<ChapterPurchaseResult<T>> {
      const target = paymentChapter(input)
      if (!target || !actions.userId) return Promise.reject(new ApiError('Invalid chapter or account.'))
      const key = `mando-chapter-purchase-v1:${encodeURIComponent(actions.userId)}:${target.chapterId}`
      const existing = requests.get(key)
      if (existing) return existing
      function requireCurrent() {
        if (!actions.current()) throw new ApiError('Your account changed. Please try again.')
      }
      async function run(): Promise<ChapterPurchaseResult<T>> {
        requireCurrent()
        if (actions.isMember()) return { individuallyPurchased: false }
        let receipt: Receipt | undefined
        try {
          const raw = actions.storage.getItem(key)
          if (raw !== null) {
            const saved: unknown = JSON.parse(raw)
            if (!saved || typeof saved !== 'object') throw new Error('Invalid receipt')
            const item = saved as Partial<Receipt>
            if (item.userId !== actions.userId || item.chapterId !== target!.chapterId || !['buying', 'purchased'].includes(item.state || '')) throw new Error('Invalid receipt')
            receipt = item as Receipt
          }
        }
        catch { throw new ApiError('Purchase recovery data is unavailable. Please check your coin history before buying again.') }
        if (receipt) {
          try {
            const chapter = await actions.read(target!)
            requireCurrent()
            return { chapter, individuallyPurchased: receipt.state === 'purchased' && !actions.isMember() }
          }
          catch (error) {
            if (apiCode(error) === -101) throw new ApiError('Your chapter purchase is being confirmed. Please try again shortly.', -101)
            throw error
          }
        }
        requireCurrent()
        if (actions.isMember()) return { individuallyPurchased: false }
        const pending: Receipt = { userId: actions.userId, chapterId: target!.chapterId, state: 'buying' }
        try {
          actions.storage.setItem(key, JSON.stringify(pending))
        }
        catch { throw new ApiError('Unable to save purchase recovery data. Please enable browser storage and try again.') }
        try {
          await actions.buy(target!)
          // Preserve the original account's receipt even if its UI has gone away.
          actions.storage.setItem(key, JSON.stringify({ ...pending, state: 'purchased' }))
          requireCurrent()
          return { individuallyPurchased: !actions.isMember() }
        }
        catch (error) {
          // Only explicit rejection permits another buy. Network/unknown errors
          // may have happened after the server committed its debit.
          if (purchaseRejected(error)) actions.storage.removeItem(key)
          throw error
        }
      }
      // Start on a microtask so callers in this turn share the same promise.
      const request = Promise.resolve().then(() => actions.lock ? actions.lock(key, run) : run())
      requests.set(key, request)
      void request.finally(() => {
        if (requests.get(key) === request) requests.delete(key)
      }).catch(() => {})
      return request
    },
  }
}
