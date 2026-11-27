import type { ConfigGoodsCoin, ConfigGoodsMember, ConfigPayWay, PaymentCreateVO, SubscriptionPlanChangeItemVO, SubscriptionPriceVO } from '../types/backend'

export type PurchaseGoods = ConfigGoodsCoin & ConfigGoodsMember & {
  week?: number | null
  firstPeriodCost?: string | number
  renewalCost?: number
  payName?: string | null
  currency?: string | null
  priceFinal?: boolean | null
  taxPending?: boolean | null
}
export type FirstSubscriptionOffers = Record<string, { claimed: boolean, claiming: boolean, version: number }>
export const firstSubscriptionOfferKey = (userId: string) => `mando-first-subscription-offer:${encodeURIComponent(userId)}`
export const refundStatusLabels = ['Refund requested', 'Refund processing', 'Refunded', 'Refund rejected', 'Refund failed']
export function refundResultLabel(value: unknown): string {
  const status = value && typeof value === 'object' && 'status' in value ? value.status : undefined
  if (typeof status !== 'number' || !Number.isInteger(status) || !refundStatusLabels[status]) throw new Error('Invalid service response.')
  return refundStatusLabels[status]!
}

export function paymentCreation(value: unknown): PaymentCreateVO {
  if (!value || typeof value !== 'object') throw new Error('Invalid service response.')
  const data = value as PaymentCreateVO
  if ((data.plan_change_scheduled != null && typeof data.plan_change_scheduled !== 'boolean')
    || (data.url != null && typeof data.url !== 'string')
    || (data.order_id != null && typeof data.order_id !== 'string')) throw new Error('Invalid service response.')
  if (!data.plan_change_scheduled && !data.order_id?.trim()) throw new Error('No system order ID was returned. Please try again.')
  return data
}

export interface CatalogProduct {
  id?: number | null
  cost?: string | number | null
  original_cost?: string | number | null
  coin?: number | null
  award_coin?: number | null
  title?: string | null
  month?: number | null
  week?: number | null
  firstPeriodCost?: string | number | null
  renewalCost?: string | number | null
  payName?: string | null
  currency?: string | null
  priceFinal?: boolean | null
  taxPending?: boolean | null
  describe?: string | null
  price_describe?: string | null
  is_hot?: number | null
}
export interface PaymentCatalog {
  disposable_coin?: CatalogProduct[] | null
  coin?: CatalogProduct[] | null
  member?: CatalogProduct[] | null
}

function price(value: CatalogProduct['cost']) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value))) return
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined
}

/** Adapt the unified catalog without reordering or substituting price IDs. */
export function catalogProducts(catalog: PaymentCatalog | null, kind: 'coin' | 'member') {
  const items = kind === 'coin' ? [...(catalog?.disposable_coin || []), ...(catalog?.coin || [])] : catalog?.member || []
  return availableProducts(items.map(item => ({
    id: item.id, currentCost: price(item.cost), originalCost: price(item.original_cost),
    coin: item.coin, awardCoin: item.award_coin, name: item.title, month: item.month, week: item.week,
    firstPeriodCost: price(item.firstPeriodCost) == null ? undefined : item.firstPeriodCost!,
    renewalCost: price(item.renewalCost), payName: item.payName, currency: item.currency,
    priceFinal: item.priceFinal, taxPending: item.taxPending,
    describe: item.describe, priceDescribe: item.price_describe, isHot: item.is_hot,
  })))
}

export function subscriptionProducts(items: SubscriptionPriceVO[]) {
  return catalogProducts({ member: items.filter(item => item.status !== 0).map(item => ({
    ...item, cost: item.currentCost ?? item.firstPeriodCost, original_cost: item.originalCost,
    title: item.name, price_describe: item.priceDescribe, is_hot: item.isHot,
  })) }, 'member')
}

export function memberExpectedAmount(item: PurchaseGoods | undefined, payName: string) {
  if (!payName || item?.payName !== payName || item.currency !== 'USD'
    || (item.priceFinal !== true && item.taxPending !== true)) return
  return item.firstPeriodCost
}

export function planRenewalPrice(plan: SubscriptionPlanChangeItemVO, quotes: SubscriptionPriceVO[], payName: string) {
  const quote = quotes.find(item => item.id === plan.memberId && item.payName === payName)
  const charge = price(quote?.renewalCost)
  if (charge == null || !quote?.currency || !/^[A-Z]{3}$/.test(quote.currency)
    || !plan.periodWeeks || !Number.isSafeInteger(plan.periodWeeks) || plan.periodWeeks < 1) return
  return { charge, currency: quote.currency, weeks: plan.periodWeeks }
}

export function checkoutUrl(value: string | null | undefined) {
  if (!value) return undefined
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('The payment provider returned an invalid checkout URL.')
  return url.href
}

export function webPaymentWays(items: ConfigPayWay[]) {
  // These providers support hosted Web checkout without a native or embedded SDK.
  return availablePaymentWays(items).filter(item => ['Stripe', 'Pay Pal', 'Airwallex'].includes(item.name!))
}

export function availableProducts(items: PurchaseGoods[]) {
  return items.filter(item => item.id != null && Number.isSafeInteger(item.id) && item.id > 0
    && item.currentCost != null && Number.isFinite(item.currentCost)
    && item.currentCost >= 0 && item.status !== 0)
}

export function availablePaymentWays(items: ConfigPayWay[]) {
  // The API determines the available providers for this Web product/channel.
  return items.filter(item => item.status !== 0 && !!item.name?.trim())
}

export function purchasePricing(item: PurchaseGoods) {
  const cost = item.currentCost ?? 0
  const original = item.originalCost != null && Number.isFinite(item.originalCost) && item.originalCost > cost
    ? item.originalCost
    : undefined
  // The product configuration uses 9999+ months for permanent membership.
  const monthly = item.month != null && Number.isFinite(item.month) && item.month > 0 && item.month < 9999
    ? cost / item.month
    : undefined
  return {
    original,
    monthly,
    discount: original ? Math.floor((original - cost) / original * 100) : 0,
  }
}
