import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chapterPurchaseValues } from '../app/utils/chapterPurchase.ts'

test('chapter purchase uses the listed coin price and account balance, including zero', () => {
  assert.deepEqual(chapterPurchaseValues(50, 20), { price: 50, balance: 20, insufficient: true })
  assert.deepEqual(chapterPurchaseValues(0, 0), { price: 0, balance: 0, insufficient: false })
  assert.deepEqual(chapterPurchaseValues(50, 50), { price: 50, balance: 50, insufficient: false })
})

test('missing or malformed prices cannot enable a purchase, and unknown balances are not treated as zero', () => {
  for (const price of [undefined, null, -1, NaN, Infinity]) {
    assert.equal(chapterPurchaseValues(price, 100).price, null)
  }
  assert.deepEqual(chapterPurchaseValues(null, undefined), { price: null, balance: null, insufficient: false })
  assert.deepEqual(chapterPurchaseValues(50, undefined), { price: 50, balance: null, insufficient: false })
})
