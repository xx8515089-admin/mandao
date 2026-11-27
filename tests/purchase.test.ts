import { test } from 'node:test'
import assert from 'node:assert/strict'
import { availablePaymentWays, availableProducts, purchasePricing, catalogProducts, webPaymentWays, checkoutUrl, memberExpectedAmount, paymentCreation, refundResultLabel } from '../app/utils/purchase.ts'

test('membership price separates the charge from its monthly equivalent', () => {
  const item = { currentCost: 29.99, originalCost: 59.99, month: 3 }
  const pricing = purchasePricing(item)
  assert.equal(pricing.monthly, 29.99 / 3)
  assert.equal(pricing.original, 59.99)
  assert.equal(pricing.discount, 50)
  assert.equal(item.currentCost, 29.99)
})

test('permanent and unspecified durations never advertise a monthly rate', () => {
  for (const month of [undefined, null, 0, -1, 9999, 10000, Infinity]) {
    assert.equal(purchasePricing({ currentCost: 199.99, month }).monthly, undefined)
  }
  for (const originalCost of [undefined, null, 0, 10, 19.99, NaN, Infinity]) {
    assert.deepEqual(purchasePricing({ currentCost: 19.99, originalCost }), { monthly: undefined, original: undefined, discount: 0 })
  }
})

test('only available priced products can be selected', () => {
  const valid = { id: 1, currentCost: 0, status: 1 }
  assert.deepEqual(availableProducts([valid, { id: 2 }, { id: 3, currentCost: -1 }, { currentCost: 5 }, { id: 4, currentCost: 5, status: 0 }, { id: 5, currentCost: NaN }]), [valid])
})

test('payment options use API availability and preserve exact provider names', () => {
  const ways = [{ name: 'Stripe', status: 1 }, { name: 'Pay Pal' }, { name: 'New Web Provider', status: 1 }, { name: 'Disabled', status: 0 }, { name: ' ' }, {}]
  assert.deepEqual(availablePaymentWays(ways), ways.slice(0, 3))
})

test('unified catalog keeps product IDs, server order, bonuses and decimal prices', () => {
  const catalog = {
    disposable_coin: [{ id: 7, cost: '0.99', coin: 100, award_coin: 20 }],
    coin: [{ id: 2, cost: '9.99', original_cost: '12.99' }, { id: 3, cost: '' }, { id: -1, cost: '1' }],
    member: [{ id: 21, title: 'Quarterly', month: 3, cost: '19.99', price_describe: 'Every three months', is_hot: 1 }],
  }
  const coins = catalogProducts(catalog, 'coin')
  assert.deepEqual(coins.map(item => item.id), [7, 2])
  assert.equal(coins[0]?.awardCoin, 20)
  assert.equal(coins[1]?.currentCost, 9.99)
  assert.equal(coins[1]?.originalCost, 12.99)
  assert.equal(catalogProducts(catalog, 'member')[0]?.name, 'Quarterly')
  assert.deepEqual(catalogProducts(null, 'coin'), [])
})

test('hosted checkout only offers supported Web providers returned by the server', () => {
  assert.deepEqual(webPaymentWays([
    { name: 'Pay Pal' }, { name: 'Stripe', status: 0 }, { name: 'Airwallex', status: 1 },
    { name: 'Pay Pal Layer' }, { name: 'Apple Pay' }, { name: 'Credit Card' },
  ]).map(item => item.name), ['Pay Pal', 'Airwallex'])
})

test('member confirmation requires a usable quote from the selected provider', () => {
  const valid = { id: 1, cost: '9.99', firstPeriodCost: '9.990', renewalCost: '19.99', payName: 'Stripe', currency: 'USD', taxPending: true, priceFinal: false }
  const product = (overrides = {}) => catalogProducts({ member: [{ ...valid, ...overrides }] }, 'member')[0]
  assert.equal(memberExpectedAmount(product(), 'Stripe'), '9.990')
  assert.equal(product()?.renewalCost, 19.99)
  assert.equal(memberExpectedAmount(product(), 'Pay Pal'), undefined)
  for (const overrides of [{ firstPeriodCost: null }, { firstPeriodCost: '' }, { firstPeriodCost: 'NaN' }, { currency: null }, { taxPending: false }]) {
    assert.equal(memberExpectedAmount(product(overrides), 'Stripe'), undefined)
  }
  assert.equal(memberExpectedAmount(product({ firstPeriodCost: '0.00', taxPending: false, priceFinal: true }), 'Stripe'), '0.00')
})

test('checkout destinations require a secure absolute URL without credentials', () => {
  assert.equal(checkoutUrl('https://checkout.example.com/session?id=abc'), 'https://checkout.example.com/session?id=abc')
  assert.equal(checkoutUrl(null), undefined)
  for (const value of ['javascript:alert(1)', '//checkout.example.com', 'http://checkout.example.com', 'https://user:secret@checkout.example.com']) {
    assert.throws(() => checkoutUrl(value))
  }
})

test('malformed order responses cannot masquerade as a scheduled plan change', () => {
  assert.equal(paymentCreation({ plan_change_scheduled: true, url: null }).plan_change_scheduled, true)
  assert.equal(paymentCreation({ order_id: 'order-1', url: null }).order_id, 'order-1')
  for (const value of [null, {}, { order_id: '' }, { order_id: 123 }, { plan_change_scheduled: 'false' }, { order_id: 'order-1', url: {} }]) assert.throws(() => paymentCreation(value))
})

test('refund submission reports completion only for the documented refunded status', () => {
  assert.equal(refundResultLabel({ status: 0 }), 'Refund requested')
  assert.equal(refundResultLabel({ status: 1 }), 'Refund processing')
  assert.equal(refundResultLabel({ status: 2 }), 'Refunded')
  assert.equal(refundResultLabel({ status: 3 }), 'Refund rejected')
  assert.equal(refundResultLabel({ status: 4 }), 'Refund failed')
  for (const value of [null, {}, { status: '2' }, { status: -1 }, { status: 5 }]) assert.throws(() => refundResultLabel(value))
})
