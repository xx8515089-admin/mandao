import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emailAuthStage, validAuthEmail, validateAuthPassword } from '../app/utils/emailAuth.ts'

test('new email accounts enter registration even when both binding flags are zero', () => {
  assert.equal(emailAuthStage({ status: 0, emailRegisterStatus: 0, tripartiteEmailBindStatus: 0 }), 'register')
})

test('existing accounts require reset only when neither email password nor third-party binding is present', () => {
  for (const emailRegisterStatus of [0, 1]) {
    for (const tripartiteEmailBindStatus of [0, 1]) {
      assert.equal(emailAuthStage({ status: 1, emailRegisterStatus, tripartiteEmailBindStatus }),
        emailRegisterStatus === 0 && tripartiteEmailBindStatus === 0 ? 'reset' : 'login')
    }
  }
})

test('missing or unknown account status is retryable instead of silently registering an account', () => {
  for (const value of [null, undefined, {}, { status: 2 }, { status: 1 }, { status: 1, emailRegisterStatus: -1, tripartiteEmailBindStatus: 0 }]) {
    assert.throws(() => emailAuthStage(value), /Unable to check/)
  }
})

test('email and password validation rejects blank input and limits password bytes without trimming passwords', () => {
  assert.equal(validAuthEmail(' reader@example.test '), true)
  for (const value of ['', ' ', 'invalid', 'invalid @example.test']) assert.equal(validAuthEmail(value), false)
  assert.throws(() => validateAuthPassword('   '), /required/)
  assert.throws(() => validateAuthPassword('密'.repeat(25)), /72/)
  assert.doesNotThrow(() => validateAuthPassword(' password with spaces '))
})
