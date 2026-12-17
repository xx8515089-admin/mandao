import type { Ref } from 'vue'
import { checkoutReturnChannel, checkoutTabKey, pendingOrderFromStorage, pendingOrderKey, planChangeKey } from '~/utils/checkoutAttempt'
import { paymentOrderStatus, paymentReturnPath } from '~/utils/paymentContinuation'
import { firstSubscriptionOfferKey, type FirstSubscriptionOffers } from '~/utils/purchase'

export function usePaymentReturn(accountReady: Ref<boolean>) {
  const router = useRouter()
  const nuxt = useNuxtApp()
  const { user, refresh, balance } = useAccount()
  const { sessionKey, confirmationRequired } = useSessionBinding()
  const api = useApi()
  const offers = useState<FirstSubscriptionOffers>('payment-offers', () => ({}))
  let timer: ReturnType<typeof setTimeout> | undefined
  let relayTimer: ReturnType<typeof setTimeout> | undefined
  let channel: BroadcastChannel | undefined
  let generation = 0

  function remove(key: string) {
    try {
      sessionStorage.removeItem(key)
    }
    catch { /* The payment state remains authoritative on the server. */ }
  }
  function saved(key: string) {
    try {
      return sessionStorage.getItem(key)
    }
    catch { return null }
  }

  async function handleReturn(marker: string, cancelled: boolean, relayed = false) {
    const route = router.currentRoute.value
    const attemptId = marker === 'legacy' ? undefined : marker
    const owner = user.value?.id
    const order = owner == null ? null : pendingOrderFromStorage(sessionStorage, String(owner), attemptId)
    const planKey = planChangeKey(String(owner), attemptId)
    const plan = owner == null ? null : saved(planKey)
    if (relayed && !order && !plan) return
    if (relayed) channel?.postMessage({ type: 'accepted', marker })
    const run = ++generation
    clearTimeout(timer)
    const key = sessionKey.value
    const current = () => run === generation && key === sessionKey.value && owner === user.value?.id && !confirmationRequired.value
    const savedPath = plan === '1' ? '/account/subscription' : plan || order?.returnTo
    await router.replace(paymentReturnPath(savedPath || route.fullPath))
    if (!current() || owner == null || !key) return

    async function refreshAccount() {
      await refresh()
      if (!current()) return
      await balance()
      if (!current()) return
      const keys = Object.keys(nuxt.payload.data).filter(key => /^(account-(orders|subscriptions|plan-changes)|chapter-|reader-comic-)/.test(key))
      if (keys.length) await nuxt.runWithContext(() => refreshNuxtData(keys))
    }

    if (plan) {
      if (!cancelled) await refreshAccount()
      if (current()) remove(planKey)
      return
    }
    if (!order) {
      if (!cancelled) await refreshAccount()
      return
    }
    const recordedOrder = order
    const startedAt = Date.now()
    async function check() {
      if (!current()) return
      try {
        const { data } = await api('/payment/orderQuery', { query: { orderId: recordedOrder.orderId } })
        if (!current()) return
        const status = paymentOrderStatus(data)
        if (status === 1) {
          if (recordedOrder.kind === 'member') {
            const offerKey = firstSubscriptionOfferKey(recordedOrder.userId)
            offers.value[offerKey] = { claimed: false, claiming: false, version: (offers.value[offerKey]?.version ?? 0) + 1 }
            remove(offerKey)
          }
          await refreshAccount()
        }
        if (status !== 0) {
          if (current()) remove(pendingOrderKey(recordedOrder.userId, attemptId))
          return
        }
      }
      catch { /* A temporary failure leaves the stored order available to its callback. */ }
      if (current() && !cancelled && Date.now() - startedAt < 60000) timer = setTimeout(check, 3000)
    }
    await check()
  }

  onMounted(() => {
    if (typeof BroadcastChannel !== 'undefined') channel = new BroadcastChannel(checkoutReturnChannel)
    if (channel) {
      channel.onmessage = ({ data }) => {
        const { marker, type, cancelled } = data || {}
        if (typeof marker !== 'string' || !/^[\w-]{1,80}$/.test(marker)) return
        const checkoutTab = saved(checkoutTabKey)
        if (type === 'accepted' && checkoutTab === marker) {
          clearTimeout(relayTimer)
          window.close()
        }
        else if (type === 'return' && !checkoutTab) {
          void handleReturn(marker, cancelled === true, true).catch(() => {})
        }
      }
    }
    const handle = () => {
      const { paymentReturn: marker, paymentCancelled } = router.currentRoute.value.query
      if (!accountReady.value || typeof marker !== 'string' || !/^[\w-]{1,80}$/.test(marker)) return
      const cancelled = paymentCancelled === '1'
      if (channel && saved(checkoutTabKey) === marker) {
        channel.postMessage({ type: 'return', marker, cancelled })
        // If the originating tab was closed, let this tab complete the return.
        relayTimer = setTimeout(() => {
          remove(checkoutTabKey)
          void handleReturn(marker, cancelled).catch(() => {})
        }, 1500)
      }
      else void handleReturn(marker, cancelled).catch(() => {})
    }
    watch([accountReady, () => router.currentRoute.value.fullPath], handle, { immediate: true })
  })
  onBeforeUnmount(() => {
    generation++
    clearTimeout(timer)
    clearTimeout(relayTimer)
    channel?.close()
  })
}
