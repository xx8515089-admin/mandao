import assert from 'node:assert/strict'
import { test } from 'node:test'
import { entryMode, loginFields, readAttribution } from '../shared/entryAttribution.ts'

test('first channel enables by default, explicit modes win, later visits retain the choice', () => {
  assert.equal(entryMode(null, true, false), true)
  assert.equal(entryMode('0', true, false), false)
  assert.equal(entryMode('1', false, false), true)
  assert.equal(entryMode(null, false, false), false)
  assert.equal(entryMode('invalid', false, true), true)
})

test('login attribution takes the documented URL names and preserves missing fields as null', () => {
  const values = readAttribution(new URLSearchParams('channelId=001&fbclid=a%2Bb&facebookPixelCode=123'))
  assert.deepEqual(loginFields(values), { channelId: '001', click_id: 'a+b', pixel_id: '123' })
  assert.deepEqual(loginFields(readAttribution(new URLSearchParams('channelId=&click_id=x&pixel_id=y'))), {
    channelId: null, click_id: null, pixel_id: null,
  })
})
