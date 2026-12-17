import { ApiError, apiCode, purchaseRejected } from './api.ts'
import { checkoutUrl } from './purchase.ts'

export interface PaymentChapter { comicId: string, chapterId: string, position: number }
export type ChapterPurchaseState = 'buying' | 'purchased'
export const chapterConfirmationRequired = -103
export function paymentReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return '/bookshelf'
  const path = value.split(/[?#]/, 1)[0]!
  if (!/^\/(?:[\w-]+(?:\/[\w-]+)*\/?)?$/.test(path)
    || /^\/payment\/result\/?$/.test(path)
    || (path.startsWith('/read/') && !/^\/read\/[\w-]+\/[1-9]\d*\/?$/.test(path))) return '/bookshelf'
  const url = new URL(value, 'https://mando.invalid')
  for (const key of ['sheet', 'feedbackOrderId', 'loginReturnTo', 'loginChapter', 'unlockChapter', 'rechargeTabs', 'rechargeComic', 'rechargeChapter', 'rechargePosition', 'paymentReturn', 'paymentCancelled']) {
    url.searchParams.delete(key)
  }
  return url.pathname + url.search + url.hash
}

export function paymentCallbackPath(returnTo: string, attemptId: string, cancelled = false) {
  const url = new URL(paymentReturnPath(returnTo), 'https://mando.invalid')
  url.searchParams.set('paymentReturn', attemptId)
  if (cancelled) url.searchParams.set('paymentCancelled', '1')
  return url.pathname + url.search + url.hash
}
export function paymentOrderStatus(value: unknown): -1 | 0 | 1 {
  const status = value && typeof value === 'object' && 'status' in value ? value.status : undefined
  if (status !== -1 && status !== 0 && status !== 1) throw new ApiError('Invalid service response.')
  return status
}
export function singleChapterQuote(value: unknown): number {
  if (!value || typeof value !== 'object') throw new ApiError('Invalid service response.')
  const quote = value as { consume_icon_amount?: unknown, chapter_count?: unknown }
  if (typeof quote.consume_icon_amount !== 'number' || !Number.isSafeInteger(quote.consume_icon_amount) || quote.consume_icon_amount < 0
    || (quote.chapter_count !== 0 && quote.chapter_count !== 1) || (quote.chapter_count === 0 && quote.consume_icon_amount !== 0)) throw new ApiError('Invalid service response.')
  return quote.consume_icon_amount
}
export interface PendingOrder {
  orderId: string
  userId: string
  returnTo?: string
  kind?: 'coin' | 'member'
  checkoutUrl?: string
  chapter?: PaymentChapter
  chapterPurchase?: ChapterPurchaseState
}

export function paymentChapter(value: unknown): PaymentChapter | undefined {
  if (!value || typeof value !== 'object') return
  const item = value as Record<string, unknown>
  const validId = (id: unknown): id is string => typeof id === 'string' && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))
  if (!validId(item.comicId) || !validId(item.chapterId) || typeof item.position !== 'number' || !Number.isSafeInteger(item.position) || item.position < 1) return
  return { comicId: item.comicId, chapterId: item.chapterId, position: item.position }
}

export function restorePendingOrder(value: unknown, userId: string): PendingOrder | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (item.userId !== userId || typeof item.orderId !== 'string' || !item.orderId.trim()) return null
  const kind = item.kind === 'coin' || item.kind === 'member' ? item.kind : undefined
  let url: string | undefined
  try {
    if (typeof item.checkoutUrl === 'string') url = checkoutUrl(item.checkoutUrl)
  }
  catch { /* Keep the order available for status checks. */ }
  return {
    orderId: item.orderId, userId,
    returnTo: paymentReturnPath(item.returnTo),
    kind,
    ...(url ? { checkoutUrl: url } : {}),
    chapter: kind ? paymentChapter(item.chapter) : undefined,
    chapterPurchase: item.chapterPurchase === 'buying' || item.chapterPurchase === 'purchased' ? item.chapterPurchase : undefined,
  }
}

/** Run only after orderQuery confirms payment for this account. */
export async function continuePaidChapter<T>(order: PendingOrder, actions: {
  read: () => Promise<T>
  buy: () => Promise<unknown>
  isMember?: () => boolean
  savePurchase: (state: ChapterPurchaseState | undefined) => void
  confirmed?: boolean
}): Promise<T> {
  try {
    return await actions.read()
  }
  catch (cause) {
    if (apiCode(cause) !== -101) throw cause
  }
  // Membership grants access; never turn delayed membership activation into a coin charge.
  if (order.kind !== 'coin' || actions.isMember?.()) throw new ApiError('Your membership is activating. Please try again shortly.', -101)
  // A refresh or lost purchase response must check access, not charge a second time.
  if (order.chapterPurchase) throw new ApiError('Your chapter purchase is being confirmed. Please try again shortly.', -101)
  if (!actions.confirmed) throw new ApiError('Please confirm the chapter purchase after recharging.', chapterConfirmationRequired)
  actions.savePurchase('buying')
  try {
    await actions.buy()
  }
  catch (cause) {
    // These business failures confirm that the purchase was rejected.
    if (purchaseRejected(cause)) actions.savePurchase(undefined)
    throw cause
  }
  actions.savePurchase('purchased')
  return actions.read()
}
