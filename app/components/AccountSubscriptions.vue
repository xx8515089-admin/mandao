<script setup lang="ts">
import type { SubscriptionListVO, SubscriptionCancelVO, SubscriptionPlanChangeListVO, SubscriptionRefundRequestVO } from '~/types/backend'
import { apiMessage } from '~/utils/api'
import { refundResultLabel, refundStatusLabels } from '~/utils/purchase'

const { t, date, locale } = useLocale()
const { user, loggedIn, revision, refresh: refreshAccount } = useAccount()
const { openSheet } = useSheet()
const api = useApi()
const nuxt = useNuxtApp()
const { checkSignal } = useSessionBinding()
const context = computed(() => JSON.stringify([user.value?.id, revision.value, locale.value]))
const confirmation = ref('')
const busy = ref(false)
const message = ref('')
const refundOrder = ref('')
const reason = ref('')
const { checkoutActive, beginSubscriptionAction, endSubscriptionAction } = usePayment()
let disposed = false
onBeforeUnmount(() => {
  disposed = true
})
watch(context, () => {
  confirmation.value = ''
  refundOrder.value = ''
  reason.value = ''
  message.value = ''
})
const { data: subscriptionData, error, status, refresh } = await useAsyncData('account-subscriptions', async () => {
  const key = context.value
  return { key, value: loggedIn.value ? (await api<SubscriptionListVO>('/payment/subscription/list')).data : null }
}, { watch: [context] })
const { data: plansData, error: plansError, status: plansStatus, refresh: refreshPlans } = useAsyncData('account-plan-changes', async () => {
  const key = context.value
  return { key, value: loggedIn.value ? (await api<SubscriptionPlanChangeListVO>('/payment/subscription/plan/change/list')).data : null }
}, { watch: [context] })
const { data: refundsData, error: refundsError, status: refundsStatus, refresh: refreshRefunds } = useAsyncData('account-refunds', async () => {
  const key = context.value
  return { key, value: loggedIn.value ? (await api<SubscriptionRefundRequestVO[]>('/payment/subscription/refund/list')).data || [] : [] }
}, { watch: [context] })
const data = computed(() => loggedIn.value && subscriptionData.value?.key === context.value ? subscriptionData.value.value : null)
const plans = computed(() => loggedIn.value && plansData.value?.key === context.value ? plansData.value.value : null)
const refunds = computed(() => loggedIn.value && refundsData.value?.key === context.value ? refundsData.value.value : [])
const items = computed(() => [...(data.value?.active || []), ...(data.value?.inactive || [])])
const currentSubscription = computed(() => data.value?.active?.find(item => item.memberId === plans.value?.currentMemberId && item.status === 1 && item.autoRenew === 1))
const scheduledPlan = computed(() => plans.value?.plans?.find(plan => plan.memberId === plans.value?.selectedMemberId))
const refreshOrderHistory = () => refreshNuxtData(Object.keys(nuxt.payload.data).filter(key => key.startsWith('account-orders:')))
async function applyRefund() {
  const orderId = refundOrder.value
  if (checkSignal() || busy.value || checkoutActive.value || status.value !== 'success' || error.value || !reason.value.trim() || reason.value.trim().length > 500 || !items.value.some(item => item.orderId === orderId && item.canRefund === 1)) return
  busy.value = true
  const key = context.value
  let action: ReturnType<typeof beginSubscriptionAction> | undefined
  try {
    action = beginSubscriptionAction()
    const result = (await api<SubscriptionRefundRequestVO>('/payment/subscription/refund/apply', { method: 'POST', body: { orderId, reason: reason.value.trim() } })).data
    message.value = refundResultLabel(result)
    refundOrder.value = ''
    reason.value = ''
    await refreshAccount()
    if (disposed || String(user.value?.id) !== action.owner) return
    await Promise.all([refreshRefunds(), refresh(), refreshPlans(), refreshOrderHistory()])
  }
  catch (cause) { if (!disposed && key === context.value) message.value = apiMessage(cause) }
  finally {
    if (action) endSubscriptionAction(action)
    busy.value = false
  }
}
async function cancel(orderId: string) {
  if (checkSignal() || busy.value || checkoutActive.value || status.value !== 'success' || error.value || !items.value.some(item => item.orderId === orderId && item.canCancel === 1 && item.autoRenew === 1)) return
  busy.value = true
  const key = context.value
  let action: ReturnType<typeof beginSubscriptionAction> | undefined
  try {
    action = beginSubscriptionAction()
    const result = (await api<SubscriptionCancelVO>('/payment/subscription/cancel', { method: 'POST', body: { orderId } })).data
    message.value = result.status === 'manual_cancel_required' ? 'Please cancel this subscription with the payment provider.' : result.status === 'cancelled' || result.status === 'already_cancelled' ? 'Automatic renewal cancelled.' : 'Cancellation is processing. Refresh to check its status.'
    confirmation.value = ''
    await refreshAccount()
    if (disposed || String(user.value?.id) !== action.owner) return
    await Promise.all([refresh(), refreshPlans()])
  }
  catch (cause) { if (!disposed && key === context.value) message.value = apiMessage(cause) }
  finally {
    if (action) endSubscriptionAction(action)
    busy.value = false
  }
}
async function refreshAll() {
  if (checkSignal() || busy.value || checkoutActive.value) return
  busy.value = true
  const owner = user.value?.id
  try {
    await refreshAccount()
    if (disposed || owner !== user.value?.id) return
    await Promise.all([refresh(), refreshPlans(), refreshRefunds(), refreshOrderHistory()])
  }
  catch (cause) { if (!disposed && owner === user.value?.id) message.value = apiMessage(cause) }
  finally { busy.value = false }
}
</script>

<template>
  <section>
    <button
      v-if="!loggedIn"
      class="button outline"
      @click="openSheet('login')"
    >
      {{ t('Sign in') }}
    </button>
    <ApiState
      :error="error"
      :pending="status === 'pending'"
      @retry="refresh()"
    />
    <article
      v-for="item in items"
      :key="item.orderId!"
      class="account-panel"
    >
      <h2>{{ item.name }}</h2><p>{{ item.description }}</p><p>{{ item.price }} {{ item.currency }} · {{ item.payName }}</p>
      <p>{{ t(item.status === 1 ? 'Active' : item.status === 2 ? 'Renewal cancelled' : 'Expired') }} · {{ date(item.renewalDate || item.expirationDate || '') }}</p>
      <template v-if="item.canCancel === 1 && item.autoRenew === 1 && item.orderId">
        <button
          v-if="confirmation !== item.orderId"
          class="button outline"
          @click="confirmation = item.orderId"
        >
          {{ t('Cancel renewal') }}
        </button>
        <template v-else>
          <p>{{ t('Cancel automatic renewal for this subscription?') }}</p><button
            class="button primary"
            :disabled="busy || checkoutActive"
            @click="cancel(item.orderId)"
          >
            {{ t('Confirm cancellation') }}
          </button><button
            class="button outline"
            :disabled="busy"
            @click="confirmation = ''"
          >
            {{ t('Keep subscription') }}
          </button>
        </template>
      </template>
      <p v-else-if="item.cancellationMethod === 2">
        {{ t('Manage renewal with your payment provider.') }}
      </p>
      <button
        v-if="item.canRefund === 1 && item.orderId && refundOrder !== item.orderId"
        class="button outline"
        :disabled="busy || checkoutActive"
        @click="refundOrder = item.orderId; reason = ''"
      >
        {{ t('Request refund') }}
      </button>
      <form
        v-if="refundOrder === item.orderId"
        @submit.prevent="applyRefund"
      >
        <label :for="`refund-${item.orderId}`">{{ t('Refund reason') }}</label>
        <textarea
          :id="`refund-${item.orderId}`"
          v-model="reason"
          required
          maxlength="500"
          :disabled="busy"
        />
        <p>{{ t(item.refundMethod === 2 ? 'This refund requires review.' : 'The refund status will update after processing.') }}</p>
        <button
          class="button primary"
          :disabled="busy || !reason.trim()"
        >
          {{ t('Submit refund request') }}
        </button>
        <button
          type="button"
          class="button outline"
          :disabled="busy"
          @click="refundOrder = ''"
        >
          {{ t('Cancel') }}
        </button>
      </form>
    </article>
    <section
      v-if="loggedIn"
      class="account-panel"
    >
      <h2>{{ t('Change plan') }}</h2>
      <ApiState
        :error="plansError"
        :pending="plansStatus === 'pending'"
        @retry="refreshPlans()"
      />
      <p v-if="plans?.changeScheduled === 1">
        {{ t('Plan change scheduled') }}: {{ date(plans.effectiveDate || '') }}
        · {{ t(['Preparing', 'Approval required', 'Scheduled', 'Effective', 'Failed'][plans.changeStatus ?? 0]) }}
        <template v-if="scheduledPlan?.title">
          · {{ scheduledPlan.title }}
        </template>
      </p>
      <NuxtLink
        v-if="plans?.canChange === 1 && currentSubscription && !busy && !checkoutActive"
        class="button primary"
        to="/recharge?type=member"
      >
        {{ t('View plans') }}
      </NuxtLink>
    </section>
    <section
      v-if="loggedIn"
      class="account-panel"
    >
      <h2>{{ t('Refund requests') }}</h2>
      <button
        class="button outline"
        :disabled="busy || refundsStatus === 'pending'"
        @click="refreshAll"
      >
        {{ t('Refresh') }}
      </button>
      <ApiState
        :error="refundsError"
        :pending="refundsStatus === 'pending'"
        @retry="refreshRefunds()"
      />
      <article
        v-for="refund in refunds"
        :key="refund.requestNo || refund.id!"
      >
        <p>{{ refund.orderId }} · {{ t(refund.status == null ? '—' : refundStatusLabels[refund.status] || '—') }}</p>
        <p>{{ refund.refundAmount }} · {{ date(refund.createdAt || '') }}</p>
        <p>{{ refund.reviewRemark || refund.errorMessage }}</p>
        <p v-if="refund.refundedAt">
          {{ t('Refunded') }}: {{ date(refund.refundedAt) }}
        </p>
      </article>
      <p v-if="refundsStatus === 'success' && !refunds?.length">
        {{ t('No refund requests') }}
      </p>
    </section>
    <p
      v-if="message"
      role="status"
    >
      {{ t(message) }}
    </p>
  </section>
</template>

<style scoped>
textarea { display: block; width: 100%; min-height: 90px; margin: 12px 0; }
</style>
