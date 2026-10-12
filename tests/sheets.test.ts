import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSheets } from '../app/utils/sheets.ts'

test('sheet deep links preserve nested flows', () => {
  assert.deepEqual(parseSheets('premium.login.email.reset'), ['premium', 'login', 'email', 'reset'])
  assert.deepEqual(parseSheets('feedback.category'), ['feedback', 'category'])
})

test('invalid sheet query strings cannot render partial or arbitrary panels', () => {
  for (const input of [undefined, ['login'], {}, '__proto__', 'login.unknown', '', Array(9).fill('login').join('.')]) {
    assert.deepEqual(parseSheets(input), [])
  }
})
