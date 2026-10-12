import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createReadingTap } from '../app/utils/readingTap.ts'

const point = { id: 1, x: 200, y: 400, time: 100, scroll: 500 }

test('a short tap tolerates small finger movement and can trigger only once', () => {
  const tap = createReadingTap()
  tap.start(point)
  assert.equal(tap.end({ ...point, x: 203, y: 405, time: 220 }), true)
  assert.equal(tap.end({ ...point, time: 230 }), false)
})

test('swiping away and returning to the starting point is not a tap', () => {
  const tap = createReadingTap()
  tap.start(point)
  tap.move({ ...point, y: 320, time: 150 })
  assert.equal(tap.end({ ...point, time: 250 }), false)
  tap.start(point)
  assert.equal(tap.end({ ...point, x: 250, time: 250 }), false)
})

test('scrolling, long presses, and cancelled or multi-pointer gestures do not toggle controls', () => {
  const tap = createReadingTap()
  for (const end of [{ ...point, scroll: 560 }, { ...point, time: 800 }, { ...point, id: 2 }]) {
    tap.start(point)
    assert.equal(tap.end(end), false)
  }
  tap.start(point)
  tap.cancel()
  assert.equal(tap.end({ ...point, time: 200 }), false)
  tap.start({ ...point, time: 900 })
  assert.equal(tap.end({ ...point, time: 1000 }), true)
})
