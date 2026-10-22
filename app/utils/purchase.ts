import type { ConfigGoodsCoin, ConfigGoodsMember, ConfigPayWay } from '../types/backend'

export type PurchaseGoods = ConfigGoodsCoin & ConfigGoodsMember

export function availableProducts(items: PurchaseGoods[]) {
  return items.filter(item => item.id != null && Number.isFinite(item.id)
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
