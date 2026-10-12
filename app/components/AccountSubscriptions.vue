<script setup lang="ts">
import type { SubscriptionListVO, SubscriptionCancelVO } from '~/types/backend'
import { apiMessage } from '~/utils/api'

const { t, date, locale } = useLocale()
const { loggedIn, revision, refresh: refreshAccount } = useAccount()
const { openSheet } = useSheet()
const api = useApi()
const confirmation = ref('')
const busy = ref(false)
const message = ref('')
const { data, error, status, refresh } = await useAsyncData('account-subscriptions', async () => loggedIn.value ? (await api<SubscriptionListVO>('/payment/subscription/list')).data : null, { watch: [revision, loggedIn, locale] })
const items = computed(() => [...(data.value?.active || []), ...(data.value?.inactive || [])])
async function cancel(orderId: string) {
  if (busy.value) return
  busy.value = true
  try {
    const result = (await api<SubscriptionCancelVO>('/payment/subscription/cancel', { method: 'POST', body: { orderId } })).data
    message.value = result.status === 'manual_cancel_required' ? 'Please cancel this subscription with the payment provider.' : result.status === 'cancelled' || result.status === 'already_cancelled' ? 'Automatic renewal cancelled.' : 'Cancellation is processing. Refresh to check its status.'
    confirmation.value = ''
    await refresh()
    await refreshAccount()
  }
  catch (cause) { message.value = apiMessage(cause) }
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
            :disabled="busy"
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
    </article>
    <p
      v-if="message"
      role="status"
    >
      {{ t(message) }}
    </p>
    <PurchasePanel kind="member" />
  </section>
</template>
