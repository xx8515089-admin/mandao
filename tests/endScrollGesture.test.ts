import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEndScrollGesture } from '../app/utils/endScrollGesture.ts'

test('touch must start at the preview end and move upward deliberately', () => {
  const gesture = createEndScrollGesture()
  gesture.touchStart(100, 400, false)
  assert.equal(gesture.touchEnd(100, 200, true), false, 'reaching the boundary in the same swipe must not navigate')
  for (const [x, y] of [[100, 450], [100, 370], [200, 330]]) {
    gesture.touchStart(100, 400, true)
    assert.equal(gesture.touchEnd(x!, y!, true), false, 'downward, short and diagonal swipes are ignored')
  }
  gesture.touchStart(100, 400, true)
  assert.equal(gesture.touchEnd(105, 320, true), true)
  gesture.touchStart(100, 400, true)
  assert.equal(gesture.touchEnd(100, 200, true), false, 'navigate only once while transition is pending')
})

test('cancelled touches and changes to the preview cannot trigger navigation', () => {
  const gesture = createEndScrollGesture()
  gesture.touchStart(100, 400, true)
  gesture.cancelTouch()
  assert.equal(gesture.touchEnd(100, 200, true), false)
  gesture.touchStart(100, 400, true)
  assert.equal(gesture.touchEnd(100, 200, false), false, 'a modal, hidden tab or layout change invalidates the gesture')
  gesture.touchStart(100, 400, true)
  gesture.reset()
  assert.equal(gesture.touchEnd(100, 200, true), false)
})

test('wheel momentum reaching the end is ignored until a new scroll gesture', () => {
  const gesture = createEndScrollGesture()
  assert.equal(gesture.wheel(0, 90, false, 0), false)
  assert.equal(gesture.wheel(0, 120, true, 50), false)
  assert.equal(gesture.wheel(0, 60, true, 100), false)
  assert.equal(gesture.wheel(0, 40, true, 400), false)
  assert.equal(gesture.wheel(0, 45, true, 450), true)
  assert.equal(gesture.wheel(0, 120, true, 800), false)
  gesture.reset()
  assert.equal(gesture.wheel(100, 20, true, 900), false)
  assert.equal(gesture.wheel(0, -120, true, 1200), false)
  assert.equal(gesture.wheel(0, 90, true, 1500), true)
})
