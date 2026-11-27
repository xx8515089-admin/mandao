import type { Chapter } from '~/types/comic'
import { paymentChapter, type PendingOrder, type ChapterPurchaseState, type PaymentChapter } from '~/utils/paymentContinuation'
import { checkoutRequests, pendingOrderKey, pendingOrderFromStorage, type ActiveCheckouts, type CheckoutAttempt } from '~/utils/checkoutAttempt'

export function usePayment() {
  const pendingOrder = useState<PendingOrder | null>('payment-pending', () => null)
  const activeCheckouts = useState<ActiveCheckouts>('payment-checkout-active', () => ({}))
  const subscriptionActions = useState<Record<string, string | undefined>>('payment-subscription-actions', () => ({}))
  const { user, revision } = useAccount()
  const checkoutActive = computed(() => !!activeCheckouts.value[String(user.value?.id)] || !!subscriptionActions.value[String(user.value?.id)])
  const readyChapter = useState<{ userId: string, revision: number, target: PaymentChapter, chapter: Chapter } | null>('payment-ready-chapter', () => null)
  function restore() {
    if (!import.meta.client) return
    try {
      pendingOrder.value = user.value ? pendingOrderFromStorage(sessionStorage, String(user.value.id)) : null
    }
    catch { pendingOrder.value = null }
  }
  function beginCheckout(input: Pick<CheckoutAttempt, 'kind' | 'productId' | 'payName' | 'returnTo' | 'chapter'>) {
    if (!user.value) throw new Error('Please sign in to continue.')
    sessionStorage.removeItem(`mando-plan-change:${user.value.id}`)
    const attempt = checkoutRequests(activeCheckouts.value, sessionStorage, subscriptionActions.value).begin({
      ...input, chapter: paymentChapter(input.chapter), id: crypto.randomUUID(),
      userId: String(user.value.id),
    })
    return attempt
  }
  function beginSubscriptionAction() {
    if (!user.value) throw new Error('Please sign in to continue.')
    const owner = String(user.value.id)
    return checkoutRequests(activeCheckouts.value, sessionStorage, subscriptionActions.value).beginAction({ owner, id: crypto.randomUUID() })
  }
  function endSubscriptionAction(action: { owner: string, id: string }) {
    checkoutRequests(activeCheckouts.value, sessionStorage, subscriptionActions.value).endAction(action)
  }
  function finishCheckout(attempt: CheckoutAttempt, orderId: string, url?: string) {
    const order = checkoutRequests(activeCheckouts.value, sessionStorage).complete(attempt, orderId, url)
    if (String(user.value?.id) === attempt.userId) pendingOrder.value = order
  }
  function endCheckout(attempt: CheckoutAttempt) {
    // Releasing a finished request must not depend on storage remaining available.
    if (activeCheckouts.value[attempt.userId]?.id === attempt.id) activeCheckouts.value[attempt.userId] = undefined
  }
  function savePurchase(orderId: string, state: ChapterPurchaseState | undefined) {
    if (!pendingOrder.value || pendingOrder.value.orderId !== orderId || pendingOrder.value.userId !== String(user.value?.id)) throw new Error('Payment account changed. Please sign in again.')
    const updated = { ...pendingOrder.value, chapterPurchase: state }
    sessionStorage.setItem(pendingOrderKey(updated.userId), JSON.stringify(updated))
    pendingOrder.value = updated
  }
  function prepareChapter(target: PaymentChapter, chapter: Chapter) {
    readyChapter.value = { userId: String(user.value?.id), revision: revision.value, target, chapter }
  }
  function consumeChapter(comicId: string, position: number) {
    const ready = readyChapter.value
    if (!ready || ready.userId !== String(user.value?.id) || ready.revision !== revision.value || ready.target.comicId !== comicId || ready.target.position !== position) return
    readyChapter.value = null
    return ready.chapter
  }
  function clear(orderId?: string) {
    if (orderId && pendingOrder.value?.orderId !== orderId) return
    const owner = pendingOrder.value?.userId
    pendingOrder.value = null
    try {
      if (owner) sessionStorage.removeItem(pendingOrderKey(owner))
    }
    catch { /* In-memory state is already cleared. */ }
  }
  watch(() => user.value?.id, () => {
    restore()
  })
  watch(revision, () => {
    readyChapter.value = null
  }, { flush: 'sync' })
  return { pendingOrder, checkoutActive, restore, beginCheckout, finishCheckout, endCheckout, beginSubscriptionAction, endSubscriptionAction, clear, savePurchase, prepareChapter, consumeChapter }
}
