<script setup lang="ts">
import { apiCode, apiMessage } from '~/utils/api'
import { useComicRepository } from '~/services/comics'
import { chapterConfirmationRequired, continuePaidChapter, paymentOrderStatus, paymentReturnPath, singleChapterQuote } from '~/utils/paymentContinuation'
import { firstSubscriptionOfferKey, type FirstSubscriptionOffers } from '~/utils/purchase'

const { t } = useLocale()
const { user, loggedIn, isMember, refresh: refreshAccount, balance: refreshBalance } = useAccount()
const { openSheet } = useSheet()
const { confirmationRequired, checkSignal, sessionKey } = useSessionBinding()
const { pendingOrder, restore, clear, savePurchase, prepareChapter } = usePayment()
const repo = useComicRepository()
const { purchase } = useChapterPurchase()
const api = useApi()
const checking = ref(false)
const message = ref('Payment is processing. You can check again shortly.')
const paid = ref(false)
const returnTo = ref('/bookshelf')
const quote = ref<{ orderId: string, userId: string, coins: number }>()
const checkedUnpaidOrder = ref('')
const offers = useState<FirstSubscriptionOffers>('payment-offers', () => ({}))
const canResume = computed(() => !paid.value && !checking.value && !!pendingOrder.value && checkedUnpaidOrder.value === pendingOrder.value.orderId)
const confirmingDismissal = ref(false)
const route = useRoute()
let timer: ReturnType<typeof setTimeout> | undefined
let attempts = 0
let startedAt = Date.now()
let disposed = false
async function check(confirmed = false) {
  if (checking.value || confirmationRequired.value || !pendingOrder.value || !loggedIn.value || pendingOrder.value.userId !== String(user.value?.id)) return
  clearTimeout(timer)
  const order = pendingOrder.value
  const owner = order.userId
  const requestSession = sessionKey.value
  const approved = confirmed && quote.value?.orderId === order.orderId && quote.value.userId === owner
  quote.value = undefined
  const savedReturn = order.returnTo
  const current = () => !disposed && !confirmationRequired.value && requestSession === sessionKey.value && owner === String(user.value?.id) && pendingOrder.value?.orderId === order.orderId
  const canPoll = () => attempts < 20 && Date.now() - startedAt < 60000 && !route.query.cancelled
  function requireCurrent() {
    if (!current()) throw new Error('Payment account changed. Please sign in again.')
  }
  returnTo.value = paymentReturnPath(savedReturn)
  checking.value = true
  try {
    const result = (await api<{ status: number }>('/payment/orderQuery', { query: { orderId: order.orderId } })).data
    attempts++
    if (!current()) return
    const orderStatus = paymentOrderStatus(result)
    checkedUnpaidOrder.value = orderStatus === 1 ? '' : order.orderId
    if (orderStatus === 1) {
      paid.value = true
      message.value = 'Payment confirmed.'
      if (order.kind === 'member') {
        const key = firstSubscriptionOfferKey(owner)
        offers.value[key] = { claimed: false, claiming: false, version: (offers.value[key]?.version ?? 0) + 1 }
        try {
          sessionStorage.removeItem(key)
        }
        catch { /* The application state is already cleared. */ }
      }
      await refreshAccount()
      requireCurrent()
      await refreshBalance()
      requireCurrent()
      if (order.kind === 'member') {
        await api('/payment/subscription/list')
        requireCurrent()
      }
      await refreshNuxtData(['account-subscriptions', 'account-plan-changes'])
      requireCurrent()
      if (order.chapter) {
        const target = order.chapter
        const chapter = await continuePaidChapter(order, {
          confirmed: approved,
          isMember: () => isMember.value,
          read: async () => {
            requireCurrent()
            const chapter = await repo.chapterById(target.chapterId, target.position)
            requireCurrent()
            return chapter
          },
          buy: async () => {
            requireCurrent()
            return purchase(target)
          },
          savePurchase: state => savePurchase(order.orderId, state),
        })
        requireCurrent()
        await refreshBalance()
        requireCurrent()
        prepareChapter(target, chapter)
        const destination = `/read/${target.comicId}/${target.position}`
        returnTo.value = destination
        const failure = await navigateTo(destination, { replace: true })
        if (failure) throw new Error('Unable to open this chapter. Please try again.')
      }
      clear(order.orderId)
    }
    else if (orderStatus === -1) {
      message.value = 'Payment failed.'
    }
    else if (canPoll()) {
      message.value = 'Payment is processing. You can check again shortly.'
      timer = setTimeout(check, 3000)
    }
    else message.value = 'Payment is still pending. Check again later.'
  }
  catch (cause) {
    if (current()) {
      message.value = apiMessage(cause)
      if (paid.value && apiCode(cause) === chapterConfirmationRequired && order.chapter) {
        try {
          const result = await api('/api/comics/chapter/calculate', { query: { comicsId: Number(order.chapter.comicId), chapterIds: [Number(order.chapter.chapterId)] } })
          if (current()) quote.value = { orderId: order.orderId, userId: owner, coins: singleChapterQuote(result.data) }
        }
        catch (error) { if (current()) message.value = apiMessage(error) }
      }
      // A confirmed payment can arrive before membership/reading access propagates.
      if (paid.value && apiCode(cause) === -101 && canPoll()) timer = setTimeout(check, 3000)
    }
  }
  finally {
    checking.value = false
    // Login/account recovery may finish while the previous request is still settling.
    // Continue the new account/order only after that request has released the lock.
    if (!disposed && !current() && pendingOrder.value) void check()
  }
}
onMounted(() => {
  if (restorePlanChange()) return
  restore()
  if (pendingOrder.value) check()
})
function restorePlanChange() {
  if (!import.meta.client || !user.value) return false
  try {
    const key = `mando-plan-change:${user.value.id}`
    const destination = sessionStorage.getItem(key)
    if (!destination) return false
    sessionStorage.removeItem(key)
    void navigateTo(destination === '/recharge?type=member' ? destination : '/account/subscription', { replace: true })
    return true
  }
  catch { return false }
}
watch([() => user.value?.id, () => pendingOrder.value?.orderId], ([owner, orderId], [previousOwner, previousOrder]) => {
  if (owner === previousOwner && orderId === previousOrder) return
  clearTimeout(timer)
  attempts = 0
  startedAt = Date.now()
  quote.value = undefined
  checkedUnpaidOrder.value = ''
  confirmingDismissal.value = false
  // Clearing a successfully completed order keeps its success message visible.
  if (owner !== previousOwner || orderId) {
    paid.value = false
    message.value = 'Payment is processing. You can check again shortly.'
    returnTo.value = '/bookshelf'
  }
  if (owner && restorePlanChange()) return
  if (owner && orderId) void check()
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(timer)
})
function confirmCheck(confirmed = false) {
  if (checkSignal()) return
  if (!loggedIn.value || checking.value) return
  confirmationRequired.value = false
  startedAt = Date.now()
  attempts = 0
  void check(confirmed)
}
function resumeCheckout() {
  if (checkSignal() || confirmationRequired.value || !canResume.value || !pendingOrder.value?.checkoutUrl) return
  window.location.assign(pendingOrder.value.checkoutUrl)
}
function dismissCheckout() {
  if (checkSignal() || confirmationRequired.value || !canResume.value) return
  clear(pendingOrder.value?.orderId)
}
</script>

<template>
  <div class="page-container inner-page">
    <h1>{{ t('Payment status') }}</h1>
    <p v-if="route.query.cancelled && !paid">
      {{ t('Checkout was cancelled. Your order has not been marked as paid.') }}
    </p>
    <p role="status">
      {{ t(message) }}
    </p>
    <button
      v-if="quote"
      class="button primary"
      :disabled="checking"
      @click="confirmCheck(true)"
    >
      {{ t('Confirm chapter purchase') }} · {{ quote.coins }} {{ t('Coins') }}
    </button>
    <button
      v-if="!loggedIn"
      class="button primary"
      @click="openSheet('login')"
    >
      {{ t('Sign in') }}
    </button>
    <button
      v-if="pendingOrder"
      class="button outline"
      :disabled="checking"
      @click="confirmCheck()"
    >
      {{ t(paid ? 'Try again' : 'Check payment status') }}
    </button>
    <button
      v-if="canResume && pendingOrder?.checkoutUrl"
      class="button outline"
      @click="resumeCheckout"
    >
      {{ t('Resume checkout') }}
    </button>
    <button
      v-if="canResume && !confirmingDismissal"
      class="button outline"
      @click="confirmingDismissal = true"
    >
      {{ t('Dismiss pending checkout') }}
    </button>
    <div v-if="canResume && confirmingDismissal">
      <p>{{ t('Check with the payment provider before starting a new payment. This order may still go through.') }}</p>
      <button
        class="button outline"
        @click="dismissCheckout"
      >
        {{ t('Dismiss pending checkout') }}
      </button>
    </div>
    <p v-if="!pendingOrder && !paid">
      {{ t('No pending order on this device. Check Order management for completed payments.') }}
    </p>
    <NuxtLink
      class="button outline"
      to="/account/orders"
    >{{ t('Order management') }}</NuxtLink>
    <NuxtLink
      v-if="!pendingOrder?.chapter"
      class="button outline"
      :to="returnTo"
    >{{ t(paid ? 'Continue reading' : 'Library') }}</NuxtLink>
    <ApiState
      :pending="checking"
      overlay
    />
  </div>
</template>
