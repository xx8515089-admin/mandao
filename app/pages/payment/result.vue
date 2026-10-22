<script setup lang="ts">
import { apiCode, apiMessage } from '~/utils/api'
import { useComicRepository } from '~/services/comics'
import { continuePaidChapter } from '~/utils/paymentContinuation'

const { t } = useLocale()
const { user, loggedIn, isMember, refresh: refreshAccount } = useAccount()
const { openSheet } = useSheet()
const { confirmationRequired, checkSignal } = useSessionBinding()
const { pendingOrder, restore, clear, savePurchase, prepareChapter } = usePayment()
const repo = useComicRepository()
const { purchase } = useChapterPurchase()
const api = useApi()
const checking = ref(false)
const message = ref('Payment is processing. You can check again shortly.')
const paid = ref(false)
const returnTo = ref('/bookshelf')
const route = useRoute()
let timer: ReturnType<typeof setTimeout> | undefined
let attempts = 0
let disposed = false
async function check() {
  if (checking.value || confirmationRequired.value || !pendingOrder.value || !loggedIn.value || pendingOrder.value.userId !== String(user.value?.id)) return
  clearTimeout(timer)
  const order = pendingOrder.value
  const owner = order.userId
  const savedReturn = order.returnTo
  const current = () => !disposed && !confirmationRequired.value && owner === String(user.value?.id) && pendingOrder.value?.orderId === order.orderId
  function requireCurrent() {
    if (!current()) throw new Error('Payment account changed. Please sign in again.')
  }
  if (savedReturn && /^\/(read|comic)\/[\w-]+(?:\/\d+)?$/.test(savedReturn)) returnTo.value = savedReturn
  checking.value = true
  try {
    const result = (await api<{ status: number }>('/payment/orderQuery', { query: { orderId: order.orderId } })).data
    attempts++
    if (!current()) return
    if (result.status === 1) {
      paid.value = true
      message.value = 'Payment confirmed.'
      await refreshAccount()
      requireCurrent()
      if (order.chapter) {
        const target = order.chapter
        const chapter = await continuePaidChapter(order, {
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
        prepareChapter(target, chapter)
        const destination = `/read/${target.comicId}/${target.position}`
        returnTo.value = destination
        const failure = await navigateTo(destination, { replace: true })
        if (failure) throw new Error('Unable to open this chapter. Please try again.')
      }
      clear(order.orderId)
    }
    else if (result.status === -1) {
      message.value = 'Payment failed.'
      clear(order.orderId)
    }
    else if (attempts < 10 && !route.query.cancelled) timer = setTimeout(check, 3000)
    else message.value = 'Payment is still pending. Check again later.'
  }
  catch (cause) {
    if (current()) {
      message.value = apiMessage(cause)
      // A confirmed payment can arrive before membership/reading access propagates.
      if (paid.value && apiCode(cause) === -101 && attempts < 10) timer = setTimeout(check, 3000)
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
  restore()
  if (pendingOrder.value) check()
})
watch([() => user.value?.id, () => pendingOrder.value?.orderId], ([owner, orderId], [previousOwner, previousOrder]) => {
  if (owner === previousOwner && orderId === previousOrder) return
  clearTimeout(timer)
  attempts = 0
  // Clearing a successfully completed order keeps its success message visible.
  if (owner !== previousOwner || orderId) {
    paid.value = false
    message.value = 'Payment is processing. You can check again shortly.'
    returnTo.value = '/bookshelf'
  }
  if (owner && orderId) void check()
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(timer)
})
function confirmCheck() {
  if (checkSignal()) return
  if (!loggedIn.value || checking.value) return
  confirmationRequired.value = false
  void check()
}
</script>

<template>
  <div class="page-container inner-page">
    <h1>{{ t('Payment status') }}</h1>
    <p v-if="route.query.cancelled">
      {{ t('Checkout was cancelled. Your order has not been marked as paid.') }}
    </p>
    <p role="status">
      {{ t(message) }}
    </p>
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
      @click="confirmCheck"
    >
      {{ t(paid ? 'Try again' : 'Check payment status') }}
    </button>
    <button
      v-if="pendingOrder && !paid && route.query.cancelled && !checking"
      class="button outline"
      @click="clear()"
    >
      {{ t('Dismiss cancelled checkout') }}
    </button>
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
