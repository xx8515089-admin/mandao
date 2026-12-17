import { paymentChapter, paymentReturnPath, restorePendingOrder, type PaymentChapter, type PendingOrder } from './paymentContinuation.ts'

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
export type ActiveSubscriptionActions = Record<string, string | undefined>
type PaymentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export const pendingOrderKey = (userId: string, attemptId?: string) =>
  `mando-pending-order-v2:${encodeURIComponent(userId)}${attemptId ? `:${encodeURIComponent(attemptId)}` : ''}`
export const planChangeKey = (userId: string, attemptId?: string) =>
  `mando-plan-change:${userId}${attemptId ? `:${encodeURIComponent(attemptId)}` : ''}`
export const checkoutReturnChannel = 'mando-checkout-return-v1'
export const checkoutTabKey = 'mando-external-checkout-tab'

export function pendingOrderFromStorage(storage: PaymentStorage, userId: string, attemptId?: string) {
  try {
    return restorePendingOrder(JSON.parse(storage.getItem(pendingOrderKey(userId, attemptId)) || 'null'), userId)
  }
  catch { return null }
}

/** Only deduplicate requests currently in flight. Old or uncertain orders never block a new click. */
export function checkoutRequests(active: ActiveCheckouts, storage: PaymentStorage, actions: ActiveSubscriptionActions = {}) {
  function begin(value: CheckoutAttempt) {
    if (active[value.userId] || actions[value.userId]) throw new Error('A checkout request is already in progress.')
    if (!value.id || !value.userId || !['coin', 'member'].includes(value.kind)
      || !Number.isSafeInteger(value.productId) || value.productId < 1 || !value.payName.trim()) throw new Error('Invalid checkout details.')
    const attempt = { ...value, returnTo: paymentReturnPath(value.returnTo), chapter: paymentChapter(value.chapter) }
    // Verify return-state storage before creating an order. This is not an old-order lock.
    storage.setItem('mando-payment-storage-check', '1')
    storage.removeItem('mando-payment-storage-check')
    active[attempt.userId] = attempt
    return attempt
  }
  function complete(attempt: CheckoutAttempt, orderId: string, url?: string): PendingOrder {
    if (!orderId.trim() || active[attempt.userId]?.id !== attempt.id) throw new Error('This checkout request is no longer active.')
    const order: PendingOrder = {
      orderId: orderId.trim(), userId: attempt.userId, kind: attempt.kind,
      returnTo: attempt.returnTo, chapter: paymentChapter(attempt.chapter),
      ...(url ? { checkoutUrl: url } : {}),
    }
    storage.setItem(pendingOrderKey(attempt.userId, attempt.id), JSON.stringify(order))
    return order
  }
  function end(attempt: CheckoutAttempt) {
    if (active[attempt.userId]?.id === attempt.id) active[attempt.userId] = undefined
  }
  function beginAction(value: { owner: string, id: string }) {
    if (!value.owner || !value.id) throw new Error('Please sign in to continue.')
    if (active[value.owner] || actions[value.owner]) throw new Error('A payment request is already in progress.')
    actions[value.owner] = value.id
    return value
  }
  function endAction(value: { owner: string, id: string }) {
    if (actions[value.owner] === value.id) actions[value.owner] = undefined
  }
  return { begin, complete, end, beginAction, endAction }
}
