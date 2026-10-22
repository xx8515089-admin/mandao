import { ApiError, apiCode, purchaseRejected } from './api.ts'

export interface PaymentChapter { comicId: string, chapterId: string, position: number }
export type ChapterPurchaseState = 'buying' | 'purchased'
export interface PendingOrder {
  orderId: string
  userId: string
  returnTo?: string
  kind?: 'coin' | 'member'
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
  return {
    orderId: item.orderId, userId,
    returnTo: typeof item.returnTo === 'string' && /^\/(read|comic)\/[\w-]+(?:\/\d+)?$/.test(item.returnTo) ? item.returnTo : '/bookshelf',
    kind,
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
