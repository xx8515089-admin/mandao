import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feedbackEmail, feedbackPayload } from '../app/utils/feedback.ts'

test('feedback uses the contact email, then a bound email or email account, never a social ID', () => {
  assert.equal(feedbackEmail(null), '')
  assert.equal(feedbackEmail({ email: ' reader@example.com ', accountId: 'other@example.com' }), 'reader@example.com')
  assert.equal(feedbackEmail({ bindEmail: 'bound@example.com', accountId: 'google-123' }), 'bound@example.com')
  assert.equal(feedbackEmail({ accountId: 'login@example.com' }), 'login@example.com')
  assert.equal(feedbackEmail({ accountId: 'facebook-123' }), '')
})

test('feedback requires a usable email and non-whitespace content before sending', () => {
  for (const email of ['', '  ', 'invalid', 'a@', 'two people@example.com']) {
    assert.throws(() => feedbackPayload(email, 'Help'))
  }
  assert.throws(() => feedbackPayload('reader@example.com', ' \n '), /enter your feedback/)
  assert.throws(() => feedbackPayload('reader@example.com', 'x'.repeat(2001)), /2000/)
})

test('general feedback omits order ID while order feedback preserves the exact string ID', () => {
  const body = { email: 'edited@example.com', content: 'Missing coins' }
  assert.deepEqual(feedbackPayload(' edited@example.com ', ' Missing coins\n'), body)
  assert.deepEqual(feedbackPayload('edited@example.com', 'Missing coins', ' '), body)
  assert.deepEqual(feedbackPayload('edited@example.com', 'Missing coins', ' 0009007199254740993 '), { ...body, orderId: '0009007199254740993' })
})
