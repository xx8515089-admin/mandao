<script setup lang="ts">
import type { ConfigGoodsCoin, ConfigGoodsMember, ConfigPayWay, PaymentCreateVO } from '~/types/backend'
import { apiMessage, apiCode } from '~/utils/api'

const props = defineProps<{ kind: 'coin' | 'member' }>()
const { t, money, locale } = useLocale()
const { loggedIn, revision } = useAccount()
const { openSheet, closeSheet } = useSheet()
const { pendingOrder, remember, restore } = usePayment()
const api = useApi()
const route = useRoute()
const selected = ref<number>()
const payName = ref('')
const submitting = ref(false)
const unresolved = ref(false)
const message = ref('')
const { data, error, status, refresh } = useAsyncData(`payment-goods-${props.kind}`, async () => {
  const [goods, ways] = await Promise.all([
    api<Array<ConfigGoodsCoin & ConfigGoodsMember>>(props.kind === 'coin' ? '/payment/coin/price/list' : '/payment/subscription/price/list'),
    api<ConfigPayWay[]>('/payment/payWay/list'),
  ])
  return {
    goods: (goods.data || []).filter(g => g.id != null && g.currentCost != null && g.status !== 0),
    ways: (ways.data || []).filter(w => w.status !== 0 && ['Stripe', 'Pay Pal', 'Airwallex'].includes(w.name || '')),
  }
}, { watch: [revision, locale] })
watch(data, (value) => {
  selected.value = value?.goods[0]?.id ?? undefined
  payName.value = value?.ways[0]?.name || ''
}, { immediate: true })
const product = computed(() => data.value?.goods.find(item => item.id === selected.value))
onMounted(restore)
async function checkout() {
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  if (submitting.value || unresolved.value || !product.value || !payName.value || pendingOrder.value) return
  submitting.value = true
  message.value = ''
  try {
    // Check recovery storage before asking the backend to create an order.
    sessionStorage.setItem('mando-payment-storage-check', '1')
    sessionStorage.removeItem('mando-payment-storage-check')
    const data = (await api<PaymentCreateVO>(`/payment/${props.kind}`, { method: 'POST', body: {
      payName: payName.value, [props.kind === 'coin' ? 'coinId' : 'memberId']: product.value.id,
      targetUrl: `${window.location.origin}/payment/result`, cancelUrl: `${window.location.origin}/payment/result?cancelled=1`,
      comicsId: route.params.slug ? String(route.params.slug) : undefined,
    } })).data
    if (data.plan_change_scheduled) {
      message.value = `${t('Plan change scheduled')}: ${data.effective_date || ''}`
      unresolved.value = true
      return
    }
    if (!data.order_id) throw new Error('No system order ID was returned. Please contact support before trying again.')
    remember(data.order_id, route.path)
    if (!data.url) {
      message.value = 'Order created. Check its status in Order management.'
      return
    }
    const url = new URL(data.url)
    if (url.protocol !== 'https:') throw new Error('The payment provider returned an invalid checkout URL.')
    window.location.assign(url.href)
  }
  catch (cause) {
    message.value = apiMessage(cause)
    if (apiCode(cause) === -503) {
      unresolved.value = true
      message.value = 'The order result could not be confirmed. Check Order management before starting another payment.'
    }
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <ApiState
      :error="error"
      :pending="status === 'pending'"
      @retry="refresh()"
    />
    <template v-if="data && !error">
      <fieldset class="sheet-plans coin-plans">
        <legend>{{ t(kind === 'coin' ? 'Choose a pack' : 'Premium membership') }}</legend>
        <label
          v-for="item in data.goods"
          :key="item.id!"
          :class="{ selected: selected === item.id }"
        >
          <input
            v-model="selected"
            type="radio"
            :name="`goods-${kind}`"
            :value="item.id"
            :disabled="submitting"
          >
          <strong>{{ kind === 'coin' ? `${(item.coin || 0) + (item.awardCoin || 0)} ${t('Coins')}` : item.name }}</strong>
          <span>{{ money(item.currentCost!) }}</span><small>{{ item.describe }}</small>
        </label>
      </fieldset>
      <p v-if="!data.goods.length">
        {{ t('No products available') }}
      </p>
      <div
        v-if="product"
        class="sheet-form"
      >
        <label>{{ t('Payment method') }}<select
          v-model="payName"
          :disabled="submitting"
        ><option
          v-for="way in data.ways"
          :key="way.id!"
          :value="way.name"
        >{{ way.name }}</option></select></label>
        <p v-if="!data.ways.length">
          {{ t('No supported Web payment methods are available.') }}
        </p>
        <dl class="sheet-summary">
          <div><dt>{{ t('Total (USD)') }}</dt><dd>{{ money(product.currentCost!) }}</dd></div>
        </dl>
        <button
          v-if="!pendingOrder"
          class="button primary sheet-primary"
          :disabled="submitting || unresolved || !payName"
          @click="checkout"
        >
          {{ t(loggedIn ? 'Continue to payment' : 'Sign in') }}
        </button>
        <NuxtLink
          v-else
          to="/payment/result"
          class="button outline"
          @click="closeSheet"
        >{{ t('Check pending payment') }}</NuxtLink>
      </div>
    </template>
    <p
      v-if="message"
      class="sheet-message"
      role="status"
    >
      {{ t(message) }}
    </p>
  </div>
</template>
