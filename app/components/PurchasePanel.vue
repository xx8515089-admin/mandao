<script setup lang="ts">
import type { ConfigPayWay, PaymentCreateVO, SubscriptionListVO, SubscriptionPlanChangeListVO, SubscriptionPriceVO } from '~/types/backend'
import { apiCode, apiMessage } from '~/utils/api'
import { webPaymentWays, catalogProducts, checkoutUrl, firstSubscriptionOfferKey, memberExpectedAmount, paymentCreation, planRenewalPrice, purchasePricing, subscriptionProducts, type FirstSubscriptionOffers, type PaymentCatalog, type PurchaseGoods } from '~/utils/purchase'
import type { PaymentChapter } from '~/utils/paymentContinuation'
import type { CheckoutAttempt } from '~/utils/checkoutAttempt'

const props = defineProps<{ kind: 'coin' | 'member', sticky?: boolean, resumeChapter?: PaymentChapter }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const { t, date, money, locale, localeTag } = useLocale()
const { user, loggedIn, revision } = useAccount()
const { openSheet } = useSheet()
const { checkoutActive: submitting, pendingOrder, restore, beginCheckout, finishCheckout, endCheckout } = usePayment()
const { confirmationRequired, checkSignal } = useSessionBinding()
const api = useApi()
const route = useRoute()
const selections = reactive<Partial<Record<'coin' | 'member', number>>>({})
const changeSelection = ref<{ key: string, id?: number }>()
const chosenPayName = ref('')
const message = ref('')
const rejectedOffer = ref('')
let disposed = false
const failedLogos = ref<string[]>([])
const inputGroup = useId()
const offers = useState<FirstSubscriptionOffers>('payment-offers', () => ({}))
const offerKey = computed(() => user.value ? firstSubscriptionOfferKey(String(user.value.id)) : '')
const offer = computed(() => offers.value[offerKey.value])
const discountClaimed = computed(() => offer.value?.claimed === true)
function restoreOffer() {
  const key = offerKey.value
  try {
    if (key && !offers.value[key] && sessionStorage.getItem(key) === '1') {
      offers.value[key] = { claimed: true, claiming: false, version: 0 }
    }
  }
  catch { /* Use application state if storage is unavailable. */ }
}
onMounted(() => {
  restore()
  restoreOffer()
})
watch(offerKey, restoreOffer)
const catalogKey = computed(() => `payment-goods:${JSON.stringify([user.value?.id, revision.value, locale.value])}`)
const waysKey = computed(() => `payment-ways:${JSON.stringify([user.value?.id, revision.value, locale.value])}`)
async function loadCatalog(key: string, payName?: string) {
  const { data } = await api<PaymentCatalog>('/api/config/goods', { query: { discounts: 0, payName } })
  return { key, goods: { coin: catalogProducts(data, 'coin'), member: catalogProducts(data, 'member') } }
}
const { data, error, status, refresh } = useAsyncData(catalogKey, () => loadCatalog(catalogKey.value))
const { data: waysData, error: waysError, status: waysStatus, refresh: refreshWays } = useAsyncData(waysKey, async () => {
  const key = waysKey.value
  return { key, items: webPaymentWays((await api<ConfigPayWay[]>('/api/config/pay/way')).data || []) }
})
const ways = computed(() => waysData.value?.key === waysKey.value ? waysData.value.items : [])
const subscriptionRequired = computed(() => props.kind === 'member' && loggedIn.value)
const subscriptionKey = computed(() => `recharge-subscription:${JSON.stringify([catalogKey.value, subscriptionRequired.value, inputGroup])}`)
const { data: subscriptionState, error: subscriptionError, status: subscriptionStatus, refresh: refreshSubscription } = useAsyncData(subscriptionKey, async () => {
  const key = subscriptionKey.value
  if (!subscriptionRequired.value) return { key, change: null }
  const { data: subscriptions } = await api<SubscriptionListVO>('/payment/subscription/list')
  if (!subscriptions || !Array.isArray(subscriptions.active)) throw new Error('Invalid service response.')
  const active = subscriptions.active.filter(item => item.status === 1 && item.autoRenew === 1)
  if (!active.length) return { key, change: null }
  if (key !== subscriptionKey.value) return { key, change: null }
  const { data: plans } = await api<SubscriptionPlanChangeListVO>('/payment/subscription/plan/change/list')
  const subscription = active.find(item => item.memberId === plans?.currentMemberId)
  if (!plans || !Array.isArray(plans.plans) || !subscription?.payName) throw new Error('Invalid service response.')
  if (key !== subscriptionKey.value) return { key, change: null }
  const { data: quotes } = await api<SubscriptionPriceVO[]>('/payment/subscription/price/list', { query: { payName: subscription.payName } })
  if (!Array.isArray(quotes)) throw new Error('Invalid service response.')
  return { key, change: { plans, payName: subscription.payName, quotes } }
}, { getCachedData: () => undefined })
const subscriptionReady = computed(() => !subscriptionRequired.value || (subscriptionStatus.value === 'success' && subscriptionState.value?.key === subscriptionKey.value))
const change = computed(() => subscriptionRequired.value && subscriptionReady.value ? subscriptionState.value?.change : null)
const listedWays = computed(() => change.value ? ways.value.filter(way => way.name === change.value?.payName) : ways.value)
const baseGoods = computed(() => data.value?.key === catalogKey.value ? data.value.goods[props.kind] : [])
// Derive defaults during SSR as well as hydration; async watchers do not run on the server.
const selected = computed({
  get: () => {
    if (change.value) {
      const { plans } = change.value
      return (changeSelection.value?.key === subscriptionKey.value ? changeSelection.value.id : undefined)
        ?? plans.selectedMemberId ?? plans.currentMemberId ?? undefined
    }
    return baseGoods.value.some(item => item.id === selections[props.kind]) ? selections[props.kind] : baseGoods.value[0]?.id ?? undefined
  },
  set: (value) => {
    if (change.value) changeSelection.value = { key: subscriptionKey.value, id: value }
    else selections[props.kind] = value
  },
})
const payName = computed({
  get: () => ways.value?.some(item => item.name === chosenPayName.value) ? chosenPayName.value : ways.value?.[0]?.name || '',
  set: (value) => { chosenPayName.value = value },
})
const quoteKey = computed(() => `payment-quote:${JSON.stringify([inputGroup, catalogKey.value, payName.value, offer.value?.version ?? 0])}`)
const coinQuote = useAsyncData(quoteKey, async () => {
  const key = quoteKey.value
  const provider = payName.value
  return provider ? loadCatalog(key, provider) : { key, goods: { coin: [], member: [] } }
}, { getCachedData: () => undefined })
const memberProvider = computed(() => props.kind === 'member' && subscriptionReady.value && !change.value ? payName.value : '')
const memberQuoteKey = computed(() => `recharge-member-price:${JSON.stringify([quoteKey.value, memberProvider.value])}`)
const memberQuote = useAsyncData(memberQuoteKey, async () => {
  const key = memberQuoteKey.value
  const provider = memberProvider.value
  if (!provider) return { key, goods: [] }
  const { data: prices } = await api<SubscriptionPriceVO[]>('/payment/subscription/price/list', { query: { payName: provider } })
  if (!Array.isArray(prices)) throw new Error('Invalid service response.')
  return { key, goods: subscriptionProducts(prices) }
}, { getCachedData: () => undefined })
const activeQuote = computed(() => props.kind === 'member' ? memberQuote : coinQuote)
const quoteStatus = computed(() => activeQuote.value.status.value)
const quoteError = computed(() => activeQuote.value.error.value)
const refreshQuote = () => activeQuote.value.refresh()
const quotedGoods = computed(() => {
  if (quoteStatus.value !== 'success') return []
  if (props.kind === 'member') return memberQuote.data.value?.key === memberQuoteKey.value ? memberQuote.data.value.goods : []
  return coinQuote.data.value?.key === quoteKey.value ? coinQuote.data.value.goods.coin : []
})
const checkoutGoods = computed(() => baseGoods.value.map((item) => {
  const quoted = quotedGoods.value.find(quote => quote.id === item.id)
  const expectedAmount = memberExpectedAmount(quoted, payName.value)
  const charge = props.kind === 'member' ? expectedAmount : (quoted?.currentCost ?? undefined)
  const displayItem = { ...item, ...quoted, month: quoted?.month ?? item.month, name: quoted?.name ?? item.name, describe: quoted?.describe ?? item.describe }
  const description = props.kind === 'member' && displayItem.renewalCost != null
    ? displayItem.describe?.replace(/([,，;；])[ \t]*(?=[^\s\d])/u, '$1\n')
    : displayItem.describe
  const pricingItem = props.kind === 'member' && charge != null
    ? { ...displayItem, currentCost: Number(charge), month: (displayItem.week ?? 0) > 0 ? undefined : displayItem.month }
    : quoted ?? item
  return {
    ...displayItem, expectedAmount, charge, description, renewal: undefined, badge: displayItem.isHot === 1 ? 'Popular' : '', selectable: true,
    pricing: purchasePricing(pricingItem),
  }
}))
type DisplayGoods = PurchaseGoods & {
  charge?: number | string
  expectedAmount?: number | string
  renewal?: ReturnType<typeof planRenewalPrice>
  badge: string
  selectable: boolean
  description?: string | null
  pricing: ReturnType<typeof purchasePricing>
}
const goods = computed<DisplayGoods[]>(() => {
  const context = change.value
  if (!context) return subscriptionReady.value ? checkoutGoods.value : []
  const { plans, quotes, payName: provider } = context
  const entries = plans.plans ?? []
  const extraCards = entries
    .filter(plan => Number.isSafeInteger(plan.memberId) && plan.memberId! > 0 && !baseGoods.value.some(item => item.id === plan.memberId))
    .map(plan => ({ id: plan.memberId, name: plan.title, originalCost: undefined, isHot: undefined }))
  const cards = [...baseGoods.value, ...extraCards]
  return cards.map((item) => {
    const plan = entries.find(entry => entry.memberId === item.id)
    const current = item.id === plans.currentMemberId
    const scheduled = plans.changeScheduled === 1 && plans.changeStatus === 2 && item.id === plans.selectedMemberId && !current
    const renewal = plan && planRenewalPrice(plan, quotes, provider)
    const original = renewal?.currency === 'USD' && item.originalCost != null && item.originalCost > renewal.charge ? item.originalCost : undefined
    return {
      id: item.id, name: item.name, renewal, charge: renewal?.charge,
      badge: item.isHot === 1 ? 'Popular' : '', selectable: !current && !scheduled && plans.canChange === 1 && plan?.canSelect === 1,
      description: renewal ? renewalLabel(renewal) : '',
      pricing: { original, monthly: undefined, discount: 0 },
    }
  })
})
const product = computed(() => goods.value.find(item => item.id === selected.value))
const quoteLoading = computed(() => !!payName.value && (quoteStatus.value === 'pending' || quoteStatus.value === 'idle'))
const panelError = computed(() => (subscriptionRequired.value ? subscriptionError.value : undefined) || (!change.value ? error.value : undefined))
const catalogLoading = computed(() => status.value === 'idle' || status.value === 'pending'
  || (status.value === 'success' && baseGoods.value.length > 0 && (waysStatus.value === 'idle' || waysStatus.value === 'pending' || quoteLoading.value)))
const plansLoading = computed(() => !panelError.value && (!subscriptionReady.value || (!change.value && catalogLoading.value)))
const ready = computed(() => subscriptionReady.value && product.value?.charge != null && (change.value
  ? product.value.selectable
  : status.value === 'success' && waysStatus.value === 'success' && !error.value && !waysError.value))
function retryPanel() {
  return subscriptionError.value && subscriptionRequired.value ? refreshSubscription() : refresh()
}
const amount = (value: number) => new Intl.NumberFormat(localeTag.value).format(value)
const percent = (value: number) => new Intl.NumberFormat(localeTag.value, { style: 'percent' }).format(value / 100)
function effectiveDateLabel(value?: string | null) {
  return value ? t('Effective {date}').replace('{date}', date(value)) : t('Effective next billing period')
}
function renewalLabel(renewal: NonNullable<ReturnType<typeof planRenewalPrice>>) {
  return t(renewal.weeks === 1 ? '{price} each week' : '{price} every {weeks} weeks')
    .replace('{price}', money(renewal.charge, renewal.currency)).replace('{weeks}', amount(renewal.weeks))
}
watch(() => change.value?.plans.effectiveDate, (value, _, onCleanup) => {
  if (!value) return
  const due = Date.parse(value)
  if (!(due > Date.now())) return
  let timer: ReturnType<typeof setTimeout>
  function waitUntilDue() {
    const remaining = due - Date.now()
    if (remaining > 0) timer = setTimeout(waitUntilDue, Math.min(remaining, 2147483647))
    else void refreshSubscription()
  }
  waitUntilDue()
  onCleanup(() => clearTimeout(timer))
})
watch(submitting, value => emit('busy', value), { flush: 'sync', immediate: true })
onBeforeUnmount(() => {
  disposed = true
  emit('busy', false)
})
function clearRejectedOffer() {
  const key = offerKey.value
  if (checkSignal() || !key || rejectedOffer.value !== key || submitting.value || pendingOrder.value) return
  offers.value[key] = { claimed: false, claiming: false, version: (offer.value?.version ?? 0) + 1 }
  rejectedOffer.value = ''
  message.value = ''
  try {
    sessionStorage.removeItem(key)
  }
  catch { /* Continue with the updated application state. */ }
}
async function checkout() {
  if (submitting.value || checkSignal()) return
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  if (pendingOrder.value) {
    await navigateTo('/payment/result')
    return
  }
  if (!ready.value || !product.value) return
  const target = product.value
  const planChange = change.value
  const useOffer = !planChange && discountClaimed.value
  rejectedOffer.value = ''
  confirmationRequired.value = false
  message.value = ''
  let attempt: CheckoutAttempt | undefined
  const owner = String(user.value?.id)
  const accountRevision = revision.value
  const from = route.fullPath
  const current = () => !disposed && String(user.value?.id) === owner && revision.value === accountRevision && route.fullPath === from
  try {
    // Capture the current selection and deduplicate only the request already in flight.
    const returnTo = route.path === '/recharge' && props.kind === 'member' ? '/recharge?type=member' : route.path
    attempt = beginCheckout({ kind: props.kind, productId: target.id!, payName: planChange?.payName ?? payName.value, returnTo, chapter: props.resumeChapter })
    const comicsId = attempt.chapter?.comicId || (route.params.slug ? String(route.params.slug) : undefined)
    const response = (await api<PaymentCreateVO>(`/api/payment/${attempt.kind}`, { method: 'POST', body: {
      payName: attempt.payName, [attempt.kind === 'coin' ? 'coinId' : 'memberId']: attempt.productId,
      targetUrl: `${window.location.origin}/payment/result`, cancelUrl: `${window.location.origin}/payment/result?cancelled=1`,
      comicsId,
      ...(attempt.kind === 'member' && !planChange ? { expectedAmount: target.expectedAmount, ...(useOffer ? { discounts: '1' } : {}) } : {}),
    } })).data
    const data = paymentCreation(planChange && response?.plan_change_status === 1 ? { ...response, plan_change_scheduled: true } : response)
    if (planChange && (!data.plan_change_scheduled || ![1, 2].includes(data.plan_change_status ?? 0))) throw new Error('Invalid service response.')
    if (data?.plan_change_scheduled) {
      if (!current()) return
      const url = checkoutUrl(data.url)
      if (url && (!planChange || data.plan_change_status === 1)) {
        sessionStorage.setItem(`mando-plan-change:${owner}`, planChange ? '/recharge?type=member' : '1')
        window.location.assign(url)
      }
      else if (planChange && data.plan_change_status === 1) {
        throw new Error('Invalid service response.')
      }
      else if (planChange && target.renewal) {
        message.value = [t('Plan change scheduled'), effectiveDateLabel(data.effective_date), renewalLabel(target.renewal), t('No charge today')].join(' · ')
        changeSelection.value = undefined
        await refreshSubscription()
        if (current()) await refreshNuxtData('account-plan-changes')
      }
      else {
        message.value = `${t('Plan change scheduled')}: ${data.effective_date || ''}`
        await refreshNuxtData('account-plan-changes')
      }
      return
    }
    if (typeof data?.order_id !== 'string' || !data.order_id.trim()) throw new Error('No system order ID was returned. Please try again.')
    let url: string | undefined
    try {
      url = checkoutUrl(data.url)
    }
    finally { finishCheckout(attempt, data.order_id, url) }
    // A request from a closed Sheet/page may save recovery data, but cannot hijack navigation.
    if (!current()) return
    if (!url) {
      await navigateTo('/payment/result')
      return
    }
    window.location.assign(url)
  }
  catch (cause) {
    if (current()) {
      message.value = apiMessage(cause)
      if (attempt?.kind === 'member' && apiCode(cause) === -1 && !pendingOrder.value) {
        if (useOffer) rejectedOffer.value = offerKey.value
        await (planChange ? refreshSubscription() : refreshQuote())
      }
    }
  }
  finally {
    try {
      if (attempt) endCheckout(attempt)
    }
    catch (cause) {
      if (current()) message.value = apiMessage(cause)
    }
  }
}
</script>

<template>
  <div
    class="purchase-panel"
    :class="{ 'purchase-panel-sticky': sticky, 'purchase-panel-member': kind === 'member' }"
  >
    <ApiState
      v-if="submitting"
      pending
      overlay
    />
    <div
      v-if="plansLoading"
      class="purchase-skeleton"
      role="status"
      :aria-label="t('Loading…')"
    >
      <div
        class="purchase-plans"
        aria-hidden="true"
      >
        <div
          v-for="index in baseGoods.length || 5"
          :key="index"
          class="purchase-plan purchase-plan-placeholder"
        >
          <span class="purchase-bone purchase-bone-circle" />
          <span class="purchase-plan-copy">
            <span class="purchase-bone purchase-bone-title" />
            <span class="purchase-bone purchase-bone-detail" />
            <span class="purchase-bone purchase-bone-caption" />
          </span>
          <span class="purchase-plan-price">
            <span class="purchase-bone purchase-bone-price" />
            <span class="purchase-bone purchase-bone-period" />
          </span>
        </div>
      </div>
    </div>
    <ApiState
      v-else
      :error="panelError"
      @retry="retryPanel"
    />
    <template v-if="subscriptionReady && !panelError && (change || status === 'success')">
      <fieldset
        v-if="goods.length && !plansLoading"
        class="purchase-plans"
        :disabled="submitting"
      >
        <legend class="sr-only">
          {{ t(kind === 'coin' ? 'Choose a pack' : 'Choose a plan') }}
        </legend>
        <label
          v-for="item in goods"
          :key="item.id!"
          class="purchase-plan"
          :class="{ 'is-selected': selected === item.id, 'purchase-plan-member': kind === 'member' }"
        >
          <input
            v-model="selected"
            class="sr-only"
            type="radio"
            :name="`${inputGroup}-goods-${kind}`"
            :value="item.id"
          >
          <span
            v-if="kind === 'member' && item.badge"
            class="purchase-member-badge"
          >{{ t(item.badge) }}</span>
          <span
            v-if="kind === 'coin'"
            class="purchase-check"
            aria-hidden="true"
          ><AppIcon
            v-if="selected === item.id"
            name="Check"
            :size="12"
          /></span>
          <span class="purchase-plan-copy">
            <span
              v-if="kind === 'coin' && item.isHot === 1"
              class="purchase-popular"
            ><AppIcon
              name="Flame"
              :size="11"
            />{{ t('Popular') }}</span>
            <strong
              v-if="kind === 'member'"
              class="purchase-plan-name"
            >{{ item.name || t('Premium membership') }}</strong>
            <strong
              v-else
              class="purchase-plan-coins"
            >
              <img
                src="/illustrations/coin-balance.webp"
                width="22"
                height="22"
                alt=""
              >
              <span>{{ amount(item.coin || 0) }} <em v-if="item.awardCoin && item.awardCoin > 0">+ {{ amount(item.awardCoin) }}</em></span>
            </strong>
            <span
              v-if="kind === 'member' && item.charge != null && (item.pricing.original || item.pricing.monthly != null)"
              class="purchase-member-total"
            >
              <del v-if="item.pricing.original">{{ money(item.pricing.original) }}</del>
              <span v-if="item.pricing.monthly != null">
                {{ money(item.pricing.monthly) }} {{ t('per month') }}
              </span>
            </span>
            <span
              v-if="kind === 'coin' && item.awardCoin && item.awardCoin > 0"
              class="purchase-coin-label"
            >{{ t('Coins') }} · {{ t('Bonus included') }}</span>
            <small
              v-if="item.description"
              class="purchase-description"
            >{{ item.description }}</small>
          </span>
          <span
            v-if="item.charge != null"
            class="purchase-plan-price"
          >
            <span
              v-if="item.pricing.discount > 0"
              class="purchase-discount"
            >{{ kind === 'member' && locale === 'en' ? `${percent(item.pricing.discount)} off` : t('Save {percent}').replace('{percent}', percent(item.pricing.discount)) }}</span>
            <strong>{{ money(Number(item.charge), item.renewal?.currency) }}</strong>
            <del v-if="kind === 'coin' && item.pricing.original">{{ money(item.pricing.original) }}</del>
            <small
              v-if="item.taxPending"
              class="purchase-tax"
            >{{ t('Tax calculated at checkout') }}</small>
          </span>
          <span
            v-if="kind === 'coin' && item.priceDescribe"
            class="purchase-price-note"
          >{{ item.priceDescribe }}</span>
        </label>
      </fieldset>
      <div
        v-else-if="!goods.length"
        class="purchase-empty"
      >
        <AppIcon
          name="Wallet"
          :size="28"
        />
        <p>{{ t('No products available') }}</p>
      </div>
      <section
        v-if="goods.length && (!change || listedWays.length)"
        class="purchase-methods"
      >
        <h2>{{ t('Payment method') }}</h2>
        <div
          v-if="waysStatus === 'pending'"
          class="purchase-skeleton"
          role="status"
          :aria-label="t('Loading…')"
        >
          <div
            class="purchase-ways"
            aria-hidden="true"
          >
            <div
              v-for="index in ways?.length || 2"
              :key="index"
              class="purchase-way purchase-way-placeholder"
            >
              <span class="purchase-bone purchase-bone-logo" />
            </div>
          </div>
        </div>
        <ApiState
          v-else
          :error="waysError"
          @retry="refreshWays()"
        />
        <fieldset
          v-if="waysStatus === 'success' && ways?.length"
          class="purchase-ways"
          :disabled="submitting"
        >
          <legend class="sr-only">
            {{ t('Payment method') }}
          </legend>
          <label
            v-for="way in listedWays"
            :key="way.name!"
            class="purchase-way"
            :class="{ 'is-selected': (change?.payName ?? payName) === way.name }"
            :title="!way.logo || failedLogos.includes(way.logo) ? (way.name ?? undefined) : undefined"
          >
            <input
              class="sr-only"
              type="radio"
              :name="`${inputGroup}-payment-way`"
              :value="way.name"
              :checked="(change?.payName ?? payName) === way.name"
              :disabled="!!change"
              :aria-label="way.name ?? undefined"
              @change="payName = way.name ?? ''"
            >
            <img
              v-if="way.logo && !failedLogos.includes(way.logo)"
              :src="way.logo"
              alt=""
              referrerpolicy="no-referrer"
              @error="failedLogos.push(way.logo)"
            >
            <AppIcon
              v-else
              name="Wallet"
              :size="20"
            />
          </label>
        </fieldset>
        <p
          v-else-if="waysStatus === 'success'"
          class="purchase-unavailable"
        >
          {{ t('No payment methods are available.') }}
        </p>
      </section>
      <ApiState
        v-if="!change && product && payName && !pendingOrder && !quoteLoading"
        :error="quoteError"
        @retry="refreshQuote()"
      />
      <p v-if="!change && product && payName && !pendingOrder && quoteStatus === 'success' && !ready">
        {{ t('A price is unavailable for this payment method.') }}
      </p>
      <p v-if="change && product?.selectable && !product.renewal">
        {{ t('A price is unavailable for this payment method.') }}
        <button
          class="button outline"
          @click="refreshSubscription()"
        >
          {{ t('Try again') }}
        </button>
      </p>
      <aside
        v-if="product"
        class="purchase-notes"
      >
        <div class="purchase-notes-title">
          <AppIcon
            name="Receipt"
            :size="16"
          /><h2>{{ t('Before you pay') }}</h2>
        </div>
        <p v-if="kind === 'coin'">
          {{ t('Your selected pack includes the Coins and bonus shown above.') }}
        </p>
        <p v-else-if="change && product.selectable">
          {{ t('Effective next billing period') }} · {{ t('No charge today') }}
        </p>
        <nav :aria-label="t('Legal')">
          <NuxtLink
            to="/account/terms"
          >{{ t('Terms of Service') }}<AppIcon
            name="ArrowRight"
            :size="12"
          /></NuxtLink>
          <NuxtLink
            to="/account/privacy"
          >{{ t('Privacy Policy') }}</NuxtLink>
        </nav>
      </aside>
    </template>
    <p
      v-if="message"
      class="purchase-message"
      role="status"
    >
      {{ t(message) }}
    </p>
    <button
      v-if="kind === 'member' && discountClaimed && rejectedOffer === offerKey"
      class="button outline"
      :disabled="submitting || !!pendingOrder"
      @click="clearRejectedOffer"
    >
      {{ t('Refresh price without the first subscription offer') }}
    </button>
    <div
      v-if="pendingOrder || (!panelError && (plansLoading || product))"
      class="purchase-checkout"
      :class="{ 'is-sticky': sticky }"
    >
      <button
        class="purchase-pay"
        :disabled="submitting || (!pendingOrder && !ready)"
        @click="checkout"
      >
        <span>{{ t(pendingOrder ? 'Check payment status' : change ? 'Change plan' : loggedIn ? 'Pay now' : 'Sign in to continue') }}</span>
        <small v-if="kind === 'member' && !pendingOrder">{{ t('Cancel Anytime') }}</small>
      </button>
    </div>
  </div>
</template>

<style scoped>
.purchase-panel { min-width: 0; }
.purchase-panel-sticky { padding-bottom: calc(142px + env(safe-area-inset-bottom)); }
.purchase-plans, .purchase-ways { border: 0; margin: 0; padding: 0; min-width: 0; display: grid; gap: 12px; }
.purchase-plan { position: relative; display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 6px 12px; align-items: center; padding: 17px 16px; min-height: 90px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); cursor: pointer; transition: border-color 160ms ease, background-color 160ms ease; }
.purchase-plan.is-selected { border-color: var(--orange); box-shadow: inset 0 0 0 1px var(--orange); background: linear-gradient(110deg, var(--accent-soft), transparent), var(--surface); }
.purchase-check { display: grid; place-items: center; width: 18px; height: 18px; border: 1px solid var(--muted); border-radius: 50%; flex-shrink: 0; }
.is-selected > .purchase-check { background: var(--orange); border-color: var(--orange); color: var(--accent-ink); }
.purchase-plan:has(input:focus-visible), .purchase-way:has(input:focus-visible) { outline: 2px solid var(--orange); outline-offset: 4px; }
fieldset:disabled label { cursor: wait; }
.purchase-plan-copy { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; min-width: 0; }
.purchase-plan-name { font-size: 15px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.purchase-popular { display: inline-flex; gap: 3px; align-items: center; color: var(--orange); font-size: 9px; font-weight: 600; line-height: 1.2; }
.purchase-plan-price { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; max-width: 145px; text-align: right; }
.purchase-plan-price strong { font-size: 21px; font-weight: 700; line-height: 1.25; letter-spacing: -.5px; font-variant-numeric: tabular-nums; }
.purchase-plan-price del { font-size: 10px; color: var(--muted); }
.purchase-discount { margin-bottom: 3px; color: var(--orange); font-size: 10px; font-weight: 500; }
.purchase-description { color: var(--muted); font-size: 10px; font-weight: 400; line-height: 1.4; overflow-wrap: anywhere; }
.purchase-price-note { grid-column: 2 / -1; color: var(--orange); font-size: 10px; line-height: 1.4; overflow-wrap: anywhere; }
.purchase-plan-coins { display: flex; align-items: center; gap: 6px; font-size: 16px; font-weight: 600; line-height: 1.4; }
.purchase-plan-coins img { flex-shrink: 0; object-fit: contain; }
.purchase-plan-coins em { color: var(--orange); font-style: normal; white-space: nowrap; }
.purchase-coin-label { font-size: 10px; color: var(--muted); }
.purchase-methods { margin-top: 28px; }
.purchase-methods h2 { font-size: 15px; font-weight: 600; }
.purchase-notes h2 { font-size: 13px; font-weight: 600; }
.purchase-ways { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 8px; gap: 14px; }
.purchase-way { position: relative; display: flex; align-items: center; justify-content: center; min-width: 0; min-height: 54px; padding: 8px 10px; border: 1px solid transparent; border-radius: 999px; background: var(--raised); cursor: pointer; }
.purchase-way.is-selected { border-color: var(--orange); background: color-mix(in srgb, var(--orange) 12%, var(--paper)); }
.purchase-way > img { width: 144px; max-width: 100%; height: 32px; object-fit: contain; }
.purchase-way > svg { color: var(--muted); flex-shrink: 0; }
.purchase-unavailable { color: var(--muted); font-size: 12px; margin-top: 12px; }
.purchase-notes { margin-top: 25px; padding: 17px; border-radius: 16px; background: var(--surface); }
.purchase-notes-title { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.purchase-notes-title svg { color: var(--muted); }
.purchase-notes p { font-size: 11px; color: var(--muted); line-height: 1.8; }
.purchase-notes nav { display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 13px; }
.purchase-notes a { display: inline-flex; align-items: center; gap: 6px; font-size: 10px; text-decoration: underline; text-underline-offset: 3px; }
.purchase-message { margin-top: 18px; font-size: 12px; color: var(--orange); }
.purchase-checkout { display: grid; grid-template-columns: minmax(0, 1fr); margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--line); }
.purchase-pay { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 56px; padding: 8px 16px; border-radius: 999px; background: var(--orange); color: var(--accent-ink); font-size: 15px; font-weight: 600; line-height: 1.3; text-align: center; }
.purchase-pay small { font-size: 11px; font-weight: 500; }
.purchase-pay:disabled { opacity: 1; }
.purchase-empty { display: grid; justify-items: center; gap: 12px; padding: 36px 16px; color: var(--muted); }
.purchase-plan-placeholder { min-height: 100px; cursor: default; }
.purchase-way-placeholder { cursor: default; }
.purchase-bone { display: block; flex-shrink: 0; border-radius: 5px; background: var(--raised); animation: purchase-placeholder-pulse 1.6s ease-in-out infinite; }
.purchase-bone-circle { width: 18px; height: 18px; border-radius: 50%; }
.purchase-bone-title { width: 78%; max-width: 145px; height: 16px; margin-bottom: 4px; }
.purchase-bone-detail { width: 90px; max-width: 80%; height: 9px; }
.purchase-bone-caption { width: 65px; max-width: 60%; height: 8px; margin-top: 3px; }
.purchase-bone-price { width: 68px; height: 22px; }
.purchase-bone-period { width: 42px; height: 8px; margin-top: 5px; }
.purchase-bone-logo { width: 104px; max-width: 100%; height: 24px; border-radius: 7px; }
.purchase-checkout.is-sticky {
  position: fixed;
  z-index: 20;
  width: min(100%, var(--app-width));
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  margin: 0;
  padding: 12px 12px calc(12px + env(safe-area-inset-bottom));
  border: 1px solid color-mix(in srgb, var(--orange) 32%, var(--line));
  border-bottom: 0;
  border-radius: 12px 12px 0 0;
  background: linear-gradient(color-mix(in srgb, var(--orange) 18%, var(--paper)), var(--paper));
  box-shadow: 0 -4px 16px color-mix(in srgb, var(--orange) 18%, transparent);
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .purchase-checkout.is-sticky {
    background: linear-gradient(color-mix(in srgb, var(--orange) 14%, transparent), transparent), color-mix(in srgb, var(--paper) 72%, transparent);
    -webkit-backdrop-filter: blur(16px) saturate(135%);
    backdrop-filter: blur(16px) saturate(135%);
  }
}
.purchase-panel-member fieldset.purchase-plans { gap: 16px; }
.purchase-plan-member { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 14px; min-height: 108px; padding: 15px 17px; border-color: color-mix(in srgb, var(--ink) 24%, transparent); background: var(--raised); }
.purchase-plan-member.is-selected { border-color: var(--orange); box-shadow: inset 0 0 0 1px var(--orange); background: color-mix(in srgb, var(--orange) 12%, var(--paper)); }
.purchase-plan-member .purchase-plan-copy { gap: 4px; }
.purchase-plan-member .purchase-plan-name { font-size: 19px; font-weight: 700; }
.purchase-plan-member .purchase-description { white-space: pre-line; }
.purchase-plan-member .purchase-plan-price { gap: 5px; max-width: 180px; }
.purchase-plan-member .purchase-plan-price strong { font-size: 24px; overflow-wrap: anywhere; }
.purchase-plan-member .purchase-discount { margin-bottom: 0; font-size: 12px; font-weight: 600; }
.purchase-member-total { display: flex; flex-direction: column; gap: 1px; margin-top: 4px; color: var(--muted); font-size: 12px; }
.purchase-member-total strong { color: var(--ink); font-size: 16px; font-weight: 700; }
.purchase-member-total small { font-size: 10px; }
.purchase-member-badge { position: absolute; top: 0; right: 12px; transform: translateY(-50%); max-width: calc(100% - 24px); padding: 3px 9px; border-radius: 999px; background: var(--orange); color: var(--accent-ink); font-size: 10px; font-weight: 700; line-height: 1.25; }
.purchase-month-unit, .purchase-plan-member .purchase-tax { font-size: 10px; color: var(--muted); }
@keyframes purchase-placeholder-pulse { 50% { opacity: .45; } }
@media (max-width: 360px) {
  .purchase-plan { padding: 14px 12px; gap: 5px 8px; grid-template-columns: 16px minmax(0, 1fr) auto; }
  .purchase-plan > .purchase-check { width: 16px; height: 16px; }
  .purchase-plan-name, .purchase-plan-coins { font-size: 13px; }
  .purchase-plan-coins { gap: 3px; }
  .purchase-plan-coins img { width: 17px; height: 17px; }
  .purchase-plan-price { max-width: 112px; }
  .purchase-plan-price strong { font-size: 18px; }
  .purchase-plan-member { grid-template-columns: minmax(0, 1fr) auto; padding: 12px; }
  .purchase-plan-member .purchase-plan-price { max-width: 120px; }
  .purchase-plan-member .purchase-plan-name { font-size: 16px; }
  .purchase-plan-member .purchase-plan-price strong { font-size: 20px; }
  .purchase-pay { padding-inline: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .purchase-plan { transition: none; }
  .purchase-bone { animation: none; }
}
</style>
