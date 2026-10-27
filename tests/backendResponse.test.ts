import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCipheriv } from 'node:crypto'
import { BackendResponseConfigurationError, decodeBackendResponse } from '../server/utils/backendResponse.ts'

const key = 'fixture-key-1234'
const iv = 'fixture-iv-12345'

function encrypt(plaintext: string | Buffer, encryptionKey = key, encryptionIv = iv) {
  const cipher = createCipheriv('aes-128-ctr', Buffer.from(encryptionKey, 'utf8'), Buffer.from(encryptionIv, 'utf8'))
  return Buffer.concat([cipher.update(plaintext), cipher.final()]).toString('base64')
}

test('plain backend envelopes remain usable without response decryption configuration', () => {
  const payload = { code: 0, data: { list: [{ id: 9 }], totality: 1 } }
  assert.equal(decodeBackendResponse(payload, '', ''), payload)
  const failure = { code: -401, message: 'Sign in again', data: null }
  assert.equal(decodeBackendResponse(failure, '', ''), failure)
})

test('AES-128-CTR fixture decrypts UTF-8 JSON across multiple blocks without padding', () => {
  const ciphertext = 'ekEX2aJoU1tRiXgv0bB7d/obQMPQVc6oWl6xbPe3Yo607R0+8ajmsCSMShQtfZYQ6RLAanHcv8cdG11aeSVQZWtrjpqa8ttmOdXm609FJjvMZYp5FgfBFAPDab2asQbBNo/s5+Xyoq/sA1Kq9H/K9krw'
  assert.deepEqual(decodeBackendResponse(ciphertext, key, iv), {
    code: 0,
    data: { title: '漫画 🌙', description: 'A response spanning multiple AES blocks.', items: [1, 2, 3] },
  })
})

test('decryption preserves business errors for the existing proxy error handling', () => {
  for (const code of [-401, -409, -101, -102, 500]) {
    const payload = { code, message: 'Fixture failure', data: null }
    assert.deepEqual(decodeBackendResponse(encrypt(JSON.stringify(payload)), key, iv), payload)
  }
})

test('encrypted responses require 16 UTF-8 bytes for both the key and IV', () => {
  const ciphertext = encrypt('{"code":0,"data":null}')
  for (const [invalidKey, invalidIv] of [['', ''], ['', iv], [key, ''], ['short', iv], [key, 'too-long-for-an-iv'], ['密'.repeat(16), iv], [key, '向'.repeat(16)]]) {
    assert.throws(() => decodeBackendResponse(ciphertext, invalidKey!, invalidIv!), BackendResponseConfigurationError)
  }
  const unicodeKey = '密钥0123456789'
  const unicodeIv = '初向0123456789'
  const payload = { code: 0, data: true }
  assert.deepEqual(decodeBackendResponse(encrypt(JSON.stringify(payload), unicodeKey, unicodeIv), unicodeKey, unicodeIv), payload)
})

test('malformed ciphertext and wrong keys fail without exposing response or key material', () => {
  const validCiphertext = encrypt('{"code":0,"data":"private fixture"}')
  const invalidUtf8 = Buffer.concat([Buffer.from('{"code":0,"data":"'), Buffer.from([0xff]), Buffer.from('"}')])
  const invalidValues = ['', '!not-base64!', `${validCiphertext}!`, 'YQ==junk', encrypt('not JSON: private fixture'), encrypt(invalidUtf8)]
  for (const ciphertext of invalidValues) {
    assert.throws(() => decodeBackendResponse(ciphertext, key, iv), { message: 'Invalid backend response' })
  }
  assert.throws(() => decodeBackendResponse(validCiphertext, 'fixture-key-9999', iv), { message: 'Invalid backend response' })
  assert.throws(() => decodeBackendResponse(validCiphertext, key, 'fixture-iv-99999'), { message: 'Invalid backend response' })
})

test('decoded JSON must still satisfy the backend envelope contract', () => {
  for (const payload of [null, [], [0], 0, true, 'text', {}, { data: [] }, { code: '0', data: [] }, { code: null, data: [] }]) {
    assert.throws(() => decodeBackendResponse(encrypt(JSON.stringify(payload)), key, iv), { message: 'Invalid backend response' })
    if (typeof payload !== 'string') {
      assert.throws(() => decodeBackendResponse(payload, key, iv), { message: 'Invalid backend response' })
    }
  }
})
