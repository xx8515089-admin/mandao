<script setup lang="ts">
import { apiMessage } from '~/utils/api'

const { t } = useLocale()
const { user, loggedIn, refresh: refreshAccount } = useAccount()
const { openSheet } = useSheet()
const { pendingOrder, restore, clear } = usePayment()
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
  if (checking.value || !pendingOrder.value || !loggedIn.value || pendingOrder.value.userId !== String(user.value?.id)) return
  clearTimeout(timer)
  const owner = pendingOrder.value.userId
  const savedReturn = pendingOrder.value.returnTo
  if (savedReturn && /^\/(read|comic)\/[\w-]+(?:\/\d+)?$/.test(savedReturn)) returnTo.value = savedReturn
  checking.value = true
  try {
    const result = (await api<{ status: number }>('/payment/orderQuery', { query: { orderId: pendingOrder.value.orderId } })).data
    attempts++
    if (disposed || owner !== String(user.value?.id)) return
    if (result.status === 1) {
      paid.value = true
      message.value = 'Payment confirmed.'
      clear()
      await refreshAccount()
    }
    else if (result.status === -1) {
      message.value = 'Payment failed.'
      clear()
    }
    else if (attempts < 10 && !route.query.cancelled) timer = setTimeout(check, 3000)
    else message.value = 'Payment is still pending. Check again later.'
  }
  catch (cause) {
    if (!disposed) message.value = apiMessage(cause)
  }
  finally { checking.value = false }
}
onMounted(() => {
  restore()
  if (pendingOrder.value) check()
})
watch(loggedIn, (value) => {
  if (value) {
    restore()
    check()
  }
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(timer)
})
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
      @click="check"
    >
      {{ t('Check payment status') }}
    </button>
    <button
      v-if="pendingOrder && route.query.cancelled && !checking"
      class="button outline"
      @click="clear"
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
      class="button outline"
      :to="returnTo"
    >{{ t(paid ? 'Continue reading' : 'Library') }}</NuxtLink>
  </div>
</template>
