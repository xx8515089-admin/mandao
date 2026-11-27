import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { languageOptions, isLocale, localeTags } from '../app/locales/messages.ts'

const read = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`../app/locales/${name}.json`, import.meta.url), 'utf8'),
  ) as Record<string, string>
const en = read('en')
test('all six locales have a complete nonempty UI catalog', () => {
  assert.equal(languageOptions.length, 6)
  for (const { value } of languageOptions) {
    const messages = read(value)
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(en).sort(), value)
    for (const text of Object.values(messages))
      assert.ok(typeof text === 'string' && text.length > 0)
    assert.doesNotThrow(() =>
      new Intl.NumberFormat(localeTags[value], { style: 'currency', currency: 'USD' }).format(4.99),
    )
  }
})
test('invalid or tampered language preferences are rejected', () => {
  for (const value of [undefined, null, 'zh', '__proto__', {}, ['en']])
    assert.equal(isLocale(value), false)
  for (const { value } of languageOptions) assert.equal(isLocale(value), true)
})

test('payment labels preserve Unicode characters when stored and read', () => {
  for (const { value } of languageOptions) {
    const messages = read(value)
    for (const key of ['Claim first subscription offer', 'This refund requires review.', 'The refund status will update after processing.', 'Approval required', 'Selected plan', 'Confirm plan change', 'Refund requests', 'No refund requests', 'Confirm chapter purchase']) {
      assert.doesNotMatch(messages[key]!, /\?|\uFFFD/, `${value}: ${key}`)
    }
  }
})
