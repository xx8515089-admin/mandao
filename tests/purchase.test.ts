import { test } from 'node:test'
import assert from 'node:assert/strict'
import { availablePaymentWays, availableProducts, purchasePricing } from '../app/utils/purchase.ts'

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
