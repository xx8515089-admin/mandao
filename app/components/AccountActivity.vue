<script setup lang="ts">
import type { PayOrderRecordVO, UserCoinRecord } from '~/types/backend'

const props = defineProps<{ kind: 'coins' | 'orders' }>()
const { t, money, date, locale } = useLocale()
const { loggedIn, revision } = useAccount()
const { openSheet } = useSheet()
const api = useApi()
const page = ref(1)
const { data, error, status, refresh } = await useAsyncData(`account-${props.kind}`, async () => {
  if (!loggedIn.value) return { records: [], total: 0 }
  return (await api<{ records: Array<PayOrderRecordVO & UserCoinRecord>, total: number }>(props.kind === 'orders' ? '/payment/orderRecord/list' : '/user/coinRecord/list', { query: { page: page.value, pageSize: 20 } })).data
}, { watch: [page, revision, locale, loggedIn] })
</script>

<template>
  <div>
    <button
      v-if="!loggedIn"
      class="button primary"
      @click="openSheet('login')"
    >
      {{ t('Sign in') }}
    </button>
    <ApiState
      :error="error"
      :pending="status === 'pending'"
      @retry="refresh()"
    />
    <p
      v-if="loggedIn && !error && status === 'success' && !data?.records.length"
      class="empty-state"
    >
      {{ t('No activity to display') }}
    </p>
    <article
      v-for="item in data?.records"
      :key="item.id!"
      class="account-panel"
    >
      <template v-if="kind === 'orders'">
        <h2>{{ item.orderId }}</h2><p>{{ item.payName }} · {{ item.money == null ? '—' : money(item.money) }}</p><p>{{ t(item.status === 1 ? 'Paid' : item.status === -1 ? 'Failed' : 'Pending') }}</p><time>{{ date(item.date || '') }}</time>
      </template>
      <template v-else>
        <h2>{{ item.recordInfo || item.description || item.comicsName }}</h2><p>{{ item.coin }} {{ t('Coins') }} · {{ t('Available balance') }}: {{ item.balance }}</p><time>{{ date(item.createdAt || '') }}</time>
      </template>
    </article>
    <ApiPagination
      :page="page"
      :total="data?.total || 0"
      :size="20"
      :pending="status === 'pending'"
      @change="page = $event"
    />
  </div>
</template>
