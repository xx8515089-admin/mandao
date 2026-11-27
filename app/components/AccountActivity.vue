<script setup lang="ts">
import type { PayOrderRecordVO, PayOrderRecordVOPage, UserCoinRecord, UserCoinRecordPage } from '~/types/backend'

type ActivityItem = Omit<PayOrderRecordVO, 'id' | 'coin'> & Omit<UserCoinRecord, 'id' | 'coin'> & { id: string, coin?: string | number | null }

const props = defineProps<{ kind: 'coins' | 'orders' }>()
const { t, money, date, locale } = useLocale()
const { loggedIn, revision } = useAccount()
const { openSheet } = useSheet()
const api = useApi()
const pageSize = 20
const page = ref(1)
const infinite = computed(() => props.kind === 'coins')
const listKey = computed(() => `account-${props.kind}:${JSON.stringify([locale.value, revision.value, loggedIn.value])}`)
watch(listKey, () => {
  page.value = 1
}, { flush: 'sync' })
async function loadPage(currentPage: number): Promise<{ list: ActivityItem[], total: number }> {
  const { data } = await api<PayOrderRecordVOPage | UserCoinRecordPage>(props.kind === 'orders' ? '/payment/orderRecord/list' : '/user/coinRecord/list', { query: { page: currentPage, pageSize } })
  const list = (data.records || []).filter(item => props.kind !== 'orders' || ('type' in item && (item.type === 1 || item.type === 2))).map((item, index) => ({ ...item, id: item.id == null ? `page-${currentPage}-${index}` : String(item.id) }))
  return { list, total: data.total ?? data.records?.length ?? 0 }
}
const requestKey = computed(() => `${listKey.value}:${infinite.value ? 1 : page.value}`)
const { data, error, status, refresh } = useAsyncData(requestKey, async () => {
  const key = listKey.value
  if (!loggedIn.value) return { key, list: [], total: 0 }
  return { key, ...await loadPage(infinite.value ? 1 : page.value) }
}, { lazy: true })
const pending = computed(() => loggedIn.value && (status.value === 'pending' || status.value === 'idle'))
const { items, pending: morePending, error: moreError, hasMore, loadMore } = useInfinitePages(
  () => listKey.value,
  () => infinite.value ? data.value : undefined,
  loadPage,
  pageSize,
)
const records = computed(() => !loggedIn.value ? [] : infinite.value ? items.value : data.value?.key === listKey.value ? data.value.list : [])
function coinChange(value: ActivityItem['coin']) {
  const amount = String(value ?? '').trim()
  if (!amount) return '—'
  return Number(amount) > 0 && !amount.startsWith('+') ? `+${amount}` : amount
}
</script>

<template>
  <div :class="{ 'order-activity': kind === 'orders' }">
    <button
      v-if="!loggedIn"
      class="button primary"
      @click="openSheet('login')"
    >
      {{ t('Sign in') }}
    </button>
    <ApiState
      v-if="loggedIn"
      :error="error"
      :pending="pending"
      @retry="refresh()"
    />
    <template
      v-if="loggedIn && !error && status === 'success' && !records.length"
    >
      <section
        v-if="kind === 'orders'"
        class="orders-empty"
      >
        <img
          class="orders-empty-art"
          src="/illustrations/orders-empty.webp"
          width="216"
          height="180"
          alt=""
        >
        <h2>{{ t('No orders yet') }}</h2>
        <p>{{ t('Your purchases will appear here.') }}</p>
      </section>
      <p
        v-else
        class="empty-state"
      >
        {{ t('No activity to display') }}
      </p>
    </template>
    <div
      v-if="kind === 'orders' && records.length"
      class="order-list-heading"
    >
      <h2>{{ t('Your orders') }}</h2>
      <NuxtLink to="/recharge"><AppIcon
        name="Plus"
        :size="14"
      />{{ t('Get Coins') }}</NuxtLink>
    </div>
    <article
      v-for="item in records"
      :key="item.id"
      :class="kind === 'coins' ? 'coin-record' : 'order-record'"
    >
      <template v-if="kind === 'orders'">
        <div class="order-record-top">
          <h3>{{ item.money == null ? '—' : money(item.money) }}</h3>
          <span
            class="order-status"
            :class="item.isRefund === 1 ? 'is-refunded' : item.status === 1 ? 'is-paid' : item.status === -1 ? 'is-failed' : 'is-pending'"
          ><span aria-hidden="true" />{{ t(item.isRefund === 1 ? 'Refunded' : item.status === 1 ? 'Paid' : item.status === -1 ? 'Failed' : 'Pending') }}</span>
        </div>
        <dl class="order-record-details">
          <div>
            <dt>{{ t('Payment method') }}</dt>
            <dd>{{ item.payName || '—' }}</dd>
          </div>
          <div>
            <dt>{{ t('Order ID') }}</dt>
            <dd class="order-record-id">
              {{ item.orderId || '—' }}
            </dd>
          </div>
        </dl>
        <div class="order-record-footer">
          <time :datetime="item.date || item.createdAt || undefined">{{ date(item.date || item.createdAt || '') }}</time>
          <button
            v-if="item.orderId"
            class="order-feedback"
            @click="openSheet('feedback', { orderId: item.orderId })"
          >
            <AppIcon
              name="MessageSquare"
              :size="14"
            />{{ t('Feedback') }}
          </button>
        </div>
      </template>
      <template v-else>
        <div class="coin-record-main">
          <h2>{{ item.recordInfo || item.description || item.comicsName || t('Coin history') }}</h2>
          <div
            class="coin-record-amount"
            :class="{ 'is-credit': Number(item.coin) > 0 }"
          >
            <img
              src="/illustrations/coin-balance.webp"
              width="20"
              height="20"
              alt=""
            >
            <strong>{{ coinChange(item.coin) }}</strong>
            <span class="sr-only">{{ t('Coins') }}</span>
          </div>
        </div>
        <div class="coin-record-meta">
          <time :datetime="item.createdAt || undefined">{{ date(item.createdAt || '') }}</time>
          <p class="coin-record-balance">
            <span>{{ t('Available balance') }}</span>
            <strong>{{ item.balance ?? '—' }}</strong>
          </p>
        </div>
      </template>
    </article>
    <InfiniteLoadTrigger
      v-if="infinite && loggedIn && !pending && !error && records.length"
      :pending="morePending"
      :error="moreError"
      :has-more="hasMore"
      complete-label="All records loaded"
      @load="loadMore"
    />
    <ApiPagination
      v-if="!infinite && loggedIn"
      :page="page"
      :total="data?.total || 0"
      :size="pageSize"
      :pending="pending"
      @change="page = $event"
    />
  </div>
</template>

<style scoped>
.orders-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: clamp(340px, 70dvh, 640px); padding: 40px 20px; text-align: center; }
.orders-empty-art { display: block; width: 216px; max-width: 100%; height: 180px; margin-bottom: 18px; object-fit: contain; }
.orders-empty h2 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -.4px; }
.orders-empty p { max-width: 240px; margin: 8px 0 0; color: var(--muted); font-size: 12px; line-height: 1.7; }
.order-list-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 12px; }
.order-list-heading h2 { margin: 0; color: var(--muted); font-size: 12px; font-weight: 400; }
.order-list-heading > a { display: inline-flex; align-items: center; gap: 5px; min-height: 32px; color: var(--orange); font-size: 11px; font-weight: 500; }
.order-record { padding: 18px 18px 12px; margin-bottom: 12px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.order-record-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.order-record-top h3 { min-width: 0; margin: 0; font-size: 23px; font-weight: 600; line-height: 1.3; letter-spacing: -.5px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.order-status { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 20px; color: var(--orange); background: var(--accent-soft); font-size: 10px; font-weight: 500; }
.order-status > span { width: 5px; height: 5px; flex-shrink: 0; border-radius: 50%; background: currentColor; }
.order-status.is-paid { color: #82c8ab; background: #82c8ab12; }
.order-status.is-failed { color: #f59595; background: #f5959512; }
:global(:root[data-theme='light']) .order-status.is-paid { color: #257450; }
:global(:root[data-theme='light']) .order-status.is-failed { color: #b63838; }
.order-record-details { display: grid; gap: 9px; margin: 16px 0 14px; }
.order-record-details > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: 10px; align-items: baseline; }
.order-record-details dt { color: var(--muted); font-size: 11px; }
.order-record-details dd { min-width: 0; margin: 0; font-size: 12px; text-align: right; overflow-wrap: anywhere; }
.order-record-details .order-record-id { font-size: 11px; font-variant-numeric: tabular-nums; }
.order-record-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; min-height: 44px; padding-top: 10px; border-top: 1px solid var(--line); }
.order-record-footer time { color: var(--muted); font-size: 11px; }
.order-feedback { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; margin-left: auto; padding: 5px 10px; border: 1px solid var(--line); border-radius: 9px; font-size: 11px; }
.order-feedback:hover { background: var(--raised); }
.order-activity :deep(.load-more) { align-items: center; gap: 14px; color: var(--muted); font-size: 12px; }
.order-activity :deep(.load-more .button) { min-height: 40px; padding: 8px 12px; font-size: 12px; }
.coin-record { padding: 17px 18px 14px; margin-bottom: 12px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.coin-record-main { display: flex; align-items: flex-start; gap: 16px; }
.coin-record-main h2 { flex: 1; min-width: 0; margin: 0; font-size: 14px; font-weight: 500; line-height: 1.55; overflow-wrap: anywhere; }
.coin-record-amount { flex-shrink: 0; max-width: 42%; display: flex; align-items: center; gap: 6px; text-align: right; }
.coin-record-amount img { flex-shrink: 0; width: 20px; height: 20px; object-fit: contain; }
.coin-record-amount strong { min-width: 0; color: var(--orange); font-size: 22px; font-weight: 600; line-height: 1.2; letter-spacing: -.5px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.coin-record-amount.is-credit strong { color: #82c8ab; }
:global(:root[data-theme='light']) .coin-record-amount.is-credit strong { color: #257450; }
.coin-record-meta { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 12px; margin-top: 14px; padding-top: 11px; border-top: 1px solid var(--line); color: var(--muted); font-size: 11px; line-height: 1.5; }
.coin-record-meta time { flex-shrink: 0; }
.coin-record-balance { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 3px 6px; min-width: 0; margin: 0 0 0 auto; text-align: right; }
.coin-record-balance strong { color: var(--ink); font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
@media (max-width: 360px) {
  .order-record-details > div:last-child { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .order-record-details .order-record-id { text-align: left; }
  .coin-record { padding: 15px 14px 12px; }
  .coin-record-main { gap: 12px; }
  .coin-record-main h2 { font-size: 13px; }
  .coin-record-amount strong { font-size: 20px; }
}
</style>
