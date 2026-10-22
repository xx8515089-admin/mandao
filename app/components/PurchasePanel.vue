<script setup lang="ts">
import type { ConfigPayWay, PaymentCreateVO } from '~/types/backend'
import { apiMessage } from '~/utils/api'
import { availablePaymentWays, availableProducts, purchasePricing, type PurchaseGoods } from '~/utils/purchase'
import type { PaymentChapter } from '~/utils/paymentContinuation'
import type { CheckoutAttempt } from '~/utils/checkoutAttempt'

const props = defineProps<{ kind: 'coin' | 'member', sticky?: boolean, resumeChapter?: PaymentChapter }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const { t, money, locale, localeTag } = useLocale()
const { user, loggedIn, revision } = useAccount()
const { openSheet } = useSheet()
const { checkoutActive: submitting, beginCheckout, finishCheckout, endCheckout } = usePayment()
const { confirmationRequired, checkSignal } = useSessionBinding()
const api = useApi()
const route = useRoute()
const selections = reactive<Partial<Record<'coin' | 'member', number>>>({})
const chosenPayName = ref('')
const message = ref('')
let disposed = false
const failedLogos = ref<string[]>([])
const inputGroup = useId()
const { data, error, status, refresh } = useAsyncData(() => `payment-goods-${props.kind}`, async () => {
  const kind = props.kind
  const response = await api<PurchaseGoods[]>(kind === 'coin' ? '/payment/coin/price/list' : '/payment/subscription/price/list')
  return { kind, goods: availableProducts(response.data || []) }
}, { watch: [revision, locale] })
const { data: ways, error: waysError, status: waysStatus, refresh: refreshWays } = useAsyncData('payment-ways', async () => {
  return availablePaymentWays((await api<ConfigPayWay[]>('/payment/payWay/list')).data || [])
}, { watch: [revision, locale] })
const goods = computed(() => data.value?.kind === props.kind ? data.value.goods.map(item => ({ ...item, pricing: purchasePricing(item) })) : [])
// Derive defaults during SSR as well as hydration; async watchers do not run on the server.
const selected = computed({
  get: () => goods.value.some(item => item.id === selections[props.kind]) ? selections[props.kind] : goods.value[0]?.id ?? undefined,
  set: (value) => { selections[props.kind] = value },
})
const payName = computed({
  get: () => ways.value?.some(item => item.name === chosenPayName.value) ? chosenPayName.value : ways.value?.[0]?.name || '',
  set: (value) => { chosenPayName.value = value },
})
const product = computed(() => goods.value.find(item => item.id === selected.value))
const pending = computed(() => status.value === 'pending' || waysStatus.value === 'pending')
const ready = computed(() => !pending.value && !error.value && !waysError.value && !!product.value && ways.value?.some(way => way.name === payName.value))
const amount = (value: number) => new Intl.NumberFormat(localeTag.value).format(value)
const percent = (value: number) => new Intl.NumberFormat(localeTag.value, { style: 'percent' }).format(value / 100)
watch(submitting, value => emit('busy', value), { flush: 'sync', immediate: true })
onBeforeUnmount(() => {
  disposed = true
  emit('busy', false)
})
async function checkout() {
  if (checkSignal()) return
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  if (submitting.value || !ready.value || !product.value) return
  confirmationRequired.value = false
  message.value = ''
  let attempt: CheckoutAttempt | undefined
  const owner = String(user.value?.id)
  const accountRevision = revision.value
  const from = route.fullPath
  const current = () => !disposed && String(user.value?.id) === owner && revision.value === accountRevision && route.fullPath === from
  try {
    // Capture the current selection and deduplicate only the request already in flight.
    attempt = beginCheckout({ kind: props.kind, productId: product.value.id!, payName: payName.value, returnTo: route.path, chapter: props.resumeChapter })
    const comicsId = route.params.slug ? String(route.params.slug) : undefined
    const data = (await api<PaymentCreateVO>(`/payment/${attempt.kind}`, { method: 'POST', body: {
      payName: attempt.payName, [attempt.kind === 'coin' ? 'coinId' : 'memberId']: attempt.productId,
      targetUrl: `${window.location.origin}/payment/result`, cancelUrl: `${window.location.origin}/payment/result?cancelled=1`,
      comicsId,
    } })).data
    if (data?.plan_change_scheduled) {
      if (current()) message.value = `${t('Plan change scheduled')}: ${data.effective_date || ''}`
      return
    }
    if (typeof data?.order_id !== 'string' || !data.order_id.trim()) throw new Error('No system order ID was returned. Please try again.')
    finishCheckout(attempt, data.order_id)
    // A request from a closed Sheet/page may save recovery data, but cannot hijack navigation.
    if (!current()) return
    if (!data.url) {
      await navigateTo('/payment/result')
      return
    }
    const url = new URL(data.url)
    if (url.protocol !== 'https:') throw new Error('The payment provider returned an invalid checkout URL.')
    window.location.assign(url.href)
  }
  catch (cause) {
    if (current()) message.value = apiMessage(cause)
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
    :class="{ 'purchase-panel-sticky': sticky }"
  >
    <div
      v-if="status === 'pending'"
      class="purchase-skeleton"
      role="status"
      :aria-label="t('Loading…')"
    >
      <div
        class="purchase-plans"
        aria-hidden="true"
      >
        <div
          v-for="index in goods.length || 5"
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
      :error="error"
      @retry="refresh()"
    />
    <template v-if="status === 'success' && !error">
      <fieldset
        v-if="goods.length"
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
          :class="{ 'is-selected': selected === item.id }"
        >
          <input
            v-model="selected"
            class="sr-only"
            type="radio"
            :name="`${inputGroup}-goods-${kind}`"
            :value="item.id"
          >
          <span
            class="purchase-check"
            aria-hidden="true"
          ><AppIcon
            v-if="selected === item.id"
            name="Check"
            :size="12"
          /></span>
          <span class="purchase-plan-copy">
            <span
              v-if="item.isHot === 1"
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
              v-if="kind === 'member'"
              class="purchase-billing"
            >
              <del v-if="item.pricing.original">{{ money(item.pricing.original) }}</del>
              {{ money(item.currentCost!) }} {{ t('total') }}
            </span>
            <span
              v-else
              class="purchase-coin-label"
            >{{ t('Coins') }}<span v-if="item.awardCoin && item.awardCoin > 0"> · {{ t('Bonus included') }}</span></span>
            <small
              v-if="item.describe"
              class="purchase-description"
            >{{ item.describe }}</small>
          </span>
          <span class="purchase-plan-price">
            <span
              v-if="item.pricing.discount > 0"
              class="purchase-discount"
            >{{ t('Save {percent}').replace('{percent}', percent(item.pricing.discount)) }}</span>
            <strong>{{ money(kind === 'member' && item.pricing.monthly != null ? item.pricing.monthly : item.currentCost!) }}</strong>
            <span
              v-if="kind === 'member' && item.pricing.monthly != null"
              class="purchase-period"
            >{{ t('per month') }}</span>
            <del v-if="kind === 'coin' && item.pricing.original">{{ money(item.pricing.original) }}</del>
          </span>
          <span
            v-if="item.priceDescribe"
            class="purchase-price-note"
          >{{ item.priceDescribe }}</span>
        </label>
      </fieldset>
      <div
        v-else
        class="purchase-empty"
      >
        <AppIcon
          name="Wallet"
          :size="28"
        />
        <p>{{ t('No products available') }}</p>
      </div>
      <section
        v-if="goods.length"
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
              <span class="purchase-bone purchase-bone-method" />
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
            v-for="way in ways"
            :key="way.name!"
            class="purchase-way"
            :class="{ 'is-selected': payName === way.name }"
          >
            <input
              v-model="payName"
              class="sr-only"
              type="radio"
              :name="`${inputGroup}-payment-way`"
              :value="way.name"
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
            <span>{{ way.name }}</span>
            <span
              class="purchase-check"
              aria-hidden="true"
            ><AppIcon
              v-if="payName === way.name"
              name="Check"
              :size="11"
            /></span>
          </label>
        </fieldset>
        <p
          v-else-if="waysStatus === 'success'"
          class="purchase-unavailable"
        >
          {{ t('No payment methods are available.') }}
        </p>
      </section>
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
        <p>{{ t(kind === 'member' ? 'The total price is charged for the selected plan. Monthly prices are shown for comparison.' : 'Your selected pack includes the Coins and bonus shown above.') }}</p>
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
    <div
      v-if="status === 'pending'"
      class="purchase-checkout purchase-skeleton"
      :class="{ 'is-sticky': sticky }"
      aria-hidden="true"
    >
      <span class="purchase-total">
        <span class="purchase-bone purchase-bone-detail" />
        <span class="purchase-bone purchase-bone-price" />
      </span>
      <span class="purchase-bone purchase-bone-button" />
    </div>
    <div
      v-else-if="product && !error"
      class="purchase-checkout"
      :class="{ 'is-sticky': sticky }"
    >
      <span class="purchase-total"><small>{{ t('Total (USD)') }}</small><strong>{{ money(product.currentCost!) }}</strong></span>
      <button
        class="purchase-pay"
        :disabled="submitting || !ready"
        @click="checkout"
      >
        <span
          v-if="submitting"
          class="purchase-spinner"
          aria-hidden="true"
        />
        <span>{{ t(submitting ? 'Loading…' : loggedIn ? 'Pay now' : 'Sign in to continue') }}</span>
        <AppIcon
          v-if="!submitting"
          name="ArrowRight"
          :size="18"
        />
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
.purchase-billing { display: flex; flex-wrap: wrap; gap: 2px 6px; color: var(--muted); font-size: 10px; }
.purchase-plan-price { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; max-width: 145px; text-align: right; }
.purchase-plan-price strong { font-size: 21px; font-weight: 700; line-height: 1.25; letter-spacing: -.5px; font-variant-numeric: tabular-nums; }
.purchase-period, .purchase-plan-price del { font-size: 10px; color: var(--muted); }
.purchase-discount { margin-bottom: 3px; color: var(--orange); font-size: 10px; font-weight: 500; }
.purchase-description { color: var(--muted); font-size: 10px; font-weight: 400; line-height: 1.4; overflow-wrap: anywhere; }
.purchase-price-note { grid-column: 2 / -1; color: var(--orange); font-size: 10px; line-height: 1.4; overflow-wrap: anywhere; }
.purchase-plan-coins { display: flex; align-items: center; gap: 6px; font-size: 16px; font-weight: 600; line-height: 1.4; }
.purchase-plan-coins img { flex-shrink: 0; object-fit: contain; }
.purchase-plan-coins em { color: var(--orange); font-style: normal; white-space: nowrap; }
.purchase-coin-label { font-size: 10px; color: var(--muted); }
.purchase-methods { margin-top: 26px; }
.purchase-methods h2, .purchase-notes h2 { font-size: 13px; font-weight: 600; }
.purchase-ways { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 12px; gap: 10px; }
.purchase-way { position: relative; display: flex; align-items: center; gap: 8px; padding: 13px 12px; min-height: 58px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); cursor: pointer; }
.purchase-way.is-selected { border-color: var(--orange); background: var(--accent-soft); }
.purchase-way > img { width: 28px; max-height: 26px; object-fit: contain; flex-shrink: 0; }
.purchase-way > svg { color: var(--muted); flex-shrink: 0; }
.purchase-way > span:not(.purchase-check) { font-size: 12px; font-weight: 500; overflow-wrap: anywhere; }
.purchase-way > .purchase-check { margin-left: auto; width: 15px; height: 15px; }
.purchase-unavailable { color: var(--muted); font-size: 12px; margin-top: 12px; }
.purchase-notes { margin-top: 25px; padding: 17px; border-radius: 16px; background: var(--surface); }
.purchase-notes-title { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.purchase-notes-title svg { color: var(--muted); }
.purchase-notes p { font-size: 11px; color: var(--muted); line-height: 1.8; }
.purchase-notes nav { display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 13px; }
.purchase-notes a { display: inline-flex; align-items: center; gap: 6px; font-size: 10px; text-decoration: underline; text-underline-offset: 3px; }
.purchase-message { margin-top: 18px; font-size: 12px; color: var(--orange); }
.purchase-checkout { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 18px; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--line); }
.purchase-checkout.is-sticky { position: fixed; z-index: 20; width: min(100%, var(--app-width)); left: 50%; bottom: 0; transform: translateX(-50%); margin: 0; padding: 16px 20px calc(18px + env(safe-area-inset-bottom)); background: var(--paper); box-shadow: 0 -8px 28px #00000016; }
.purchase-total { display: flex; flex-direction: column; gap: 3px; }
.purchase-total small { font-size: 10px; color: var(--muted); }
.purchase-total strong { font-size: 22px; line-height: 1.3; letter-spacing: -.4px; }
.purchase-pay { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 50px; padding: 12px 16px; border-radius: 14px; background: linear-gradient(105deg, #ff9163, #ff704b); color: #251209; font-size: 13px; font-weight: 600; line-height: 1.5; text-align: center; }
.purchase-pay svg { flex-shrink: 0; }
.purchase-pay:disabled { opacity: .5; }
.purchase-spinner { width: 17px; height: 17px; border: 2px solid #25120933; border-top-color: currentColor; border-radius: 50%; animation: purchase-spin .8s linear infinite; flex-shrink: 0; }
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
.purchase-bone-logo { width: 26px; height: 26px; border-radius: 7px; }
.purchase-bone-method { width: 55%; height: 12px; }
.purchase-bone-button { width: 100%; min-height: 50px; border-radius: 14px; }
.purchase-skeleton .purchase-total { gap: 9px; }
@keyframes purchase-placeholder-pulse { 50% { opacity: .45; } }
@keyframes purchase-spin { to { transform: rotate(360deg); } }
@media (max-width: 360px) {
  .purchase-plan { padding: 14px 12px; gap: 5px 8px; grid-template-columns: 16px minmax(0, 1fr) auto; }
  .purchase-plan > .purchase-check { width: 16px; height: 16px; }
  .purchase-plan-name, .purchase-plan-coins { font-size: 13px; }
  .purchase-plan-coins { gap: 3px; }
  .purchase-plan-coins img { width: 17px; height: 17px; }
  .purchase-plan-price { max-width: 112px; }
  .purchase-plan-price strong { font-size: 18px; }
  .purchase-way { gap: 6px; padding: 12px 9px; }
  .purchase-way > img { width: 21px; }
  .purchase-way > span:not(.purchase-check) { font-size: 10px; }
  .purchase-checkout.is-sticky { padding-inline: 16px; gap: 12px; }
  .purchase-total strong { font-size: 20px; }
  .purchase-pay { padding-inline: 12px; font-size: 12px; gap: 6px; }
}
@media (prefers-reduced-motion: reduce) {
  .purchase-plan { transition: none; }
  .purchase-bone { animation: none; }
}
</style>
