import type { Chapter } from '~/types/comic'
import { paymentChapter, type PaymentChapter } from '~/utils/paymentContinuation'
import { checkoutRequests, type ActiveCheckouts, type CheckoutAttempt } from '~/utils/checkoutAttempt'

export function usePayment() {
  const activeCheckouts = useState<ActiveCheckouts>('payment-checkout-active', () => ({}))
  const subscriptionActions = useState<Record<string, string | undefined>>('payment-subscription-actions', () => ({}))
  const { user, revision } = useAccount()
  const checkoutActive = computed(() => !!activeCheckouts.value[String(user.value?.id)] || !!subscriptionActions.value[String(user.value?.id)])
  const readyChapter = useState<{ userId: string, revision: number, target: PaymentChapter, chapter: Chapter } | null>('payment-ready-chapter', () => null)
  function beginCheckout(input: Pick<CheckoutAttempt, 'kind' | 'productId' | 'payName' | 'returnTo' | 'chapter'>) {
    if (!user.value) throw new Error('Please sign in to continue.')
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
    checkoutRequests(activeCheckouts.value, sessionStorage).complete(attempt, orderId, url)
  }
  function endCheckout(attempt: CheckoutAttempt) {
    // Releasing a finished request must not depend on storage remaining available.
    if (activeCheckouts.value[attempt.userId]?.id === attempt.id) activeCheckouts.value[attempt.userId] = undefined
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
  watch(revision, () => {
    readyChapter.value = null
  }, { flush: 'sync' })
  return { checkoutActive, beginCheckout, finishCheckout, endCheckout, beginSubscriptionAction, endSubscriptionAction, prepareChapter, consumeChapter }
}
