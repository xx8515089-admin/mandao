import { paymentChapter, restorePendingOrder, type PaymentChapter, type PendingOrder } from './paymentContinuation.ts'

export interface CheckoutAttempt {
  id: string
  userId: string
  kind: 'coin' | 'member'
  productId: number
  payName: string
  returnTo: string
  chapter?: PaymentChapter
}
export type ActiveCheckouts = Record<string, CheckoutAttempt | undefined>
type PaymentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export const pendingOrderKey = (userId: string) => `mando-pending-order-v2:${encodeURIComponent(userId)}`
const safeReturn = (path: unknown) => typeof path === 'string' && /^\/(read|comic)\/[\w-]+(?:\/\d+)?$/.test(path) ? path : '/bookshelf'

export function pendingOrderFromStorage(storage: PaymentStorage, userId: string) {
  try {
    return restorePendingOrder(JSON.parse(storage.getItem(pendingOrderKey(userId)) || 'null'), userId)
  }
  catch { return null }
}

/** Only deduplicate requests currently in flight. Old or uncertain orders never block a new click. */
export function checkoutRequests(active: ActiveCheckouts, storage: PaymentStorage) {
  function begin(value: CheckoutAttempt) {
    if (active[value.userId]) throw new Error('A checkout request is already in progress.')
    if (!value.id || !value.userId || !['coin', 'member'].includes(value.kind)
      || !Number.isSafeInteger(value.productId) || value.productId < 1 || !value.payName.trim()) throw new Error('Invalid checkout details.')
    const attempt = { ...value, returnTo: safeReturn(value.returnTo), chapter: paymentChapter(value.chapter) }
    // Verify return-state storage before creating an order. This is not an old-order lock.
    storage.setItem('mando-payment-storage-check', '1')
    storage.removeItem('mando-payment-storage-check')
    storage.removeItem(pendingOrderKey(attempt.userId))
    active[attempt.userId] = attempt
    return attempt
  }
  function complete(attempt: CheckoutAttempt, orderId: string): PendingOrder {
    if (!orderId.trim() || active[attempt.userId]?.id !== attempt.id) throw new Error('This checkout request is no longer active.')
    const order: PendingOrder = {
      orderId: orderId.trim(), userId: attempt.userId, kind: attempt.kind,
      returnTo: attempt.returnTo, chapter: paymentChapter(attempt.chapter),
    }
    storage.setItem(pendingOrderKey(attempt.userId), JSON.stringify(order))
    return order
  }
  function end(attempt: CheckoutAttempt) {
    if (active[attempt.userId]?.id === attempt.id) active[attempt.userId] = undefined
  }
  return { begin, complete, end }
}
