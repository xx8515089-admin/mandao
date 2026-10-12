import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createChapterPull } from '../app/utils/chapterPull.ts'

const start = { x: 200, y: 650 }

test('reaching the bottom during a swipe does not arm chapter navigation', () => {
  const pull = createChapterPull()
  assert.equal(pull.start(start, false), false)
  assert.equal(pull.move({ x: 200, y: 400 }, true), 0)
  assert.equal(pull.release({ x: 200, y: 400 }, true), false)
  assert.equal(pull.start(start, true), true)
  assert.equal(pull.move({ x: 200, y: 530 }, true), 1)
  assert.equal(pull.active, true, 'full progress waits for release')
  assert.equal(pull.release({ x: 200, y: 530 }, true), true)
  assert.equal(pull.release({ x: 200, y: 530 }, true), false, 'one release cannot navigate twice')
})

test('a partial pull cancels on release and does not carry progress into the next gesture', () => {
  const pull = createChapterPull()
  pull.start(start, true)
  assert.equal(pull.move({ x: 200, y: 586 }, true), 0.5)
  assert.equal(pull.release({ x: 200, y: 586 }, true), false)
  assert.equal(pull.active, false)
  pull.start(start, true)
  assert.equal(pull.move({ x: 200, y: 646 }, true), 0)
  assert.equal(pull.release({ x: 200, y: 600 }, true), false)
})

test('full progress can be reduced by dragging back before release', () => {
  const pull = createChapterPull()
  pull.start(start, true)
  assert.equal(pull.move({ x: 200, y: 490 }, true), 1)
  assert.equal(pull.move({ x: 200, y: 586 }, true), 0.5)
  assert.equal(pull.release({ x: 200, y: 610 }, true), false)
})

test('horizontal, downward and cancelled gestures never advance a chapter', () => {
  const pull = createChapterPull()
  pull.start(start, true)
  assert.equal(pull.move({ x: 300, y: 630 }, true), 0)
  assert.equal(pull.release({ x: 200, y: 400 }, true), false, 'a horizontal gesture stays cancelled')
  pull.start(start, true)
  assert.equal(pull.release({ x: 200, y: 700 }, true), false)
  pull.start(start, true)
  pull.move({ x: 200, y: 400 }, true)
  pull.cancel()
  assert.equal(pull.release({ x: 200, y: 400 }, true), false)
})

test('leaving the bottom, opening a dialog or losing chapter access cancels a ready pull', () => {
  const pull = createChapterPull()
  pull.start(start, true)
  assert.equal(pull.move({ x: 200, y: 500 }, true), 1)
  assert.equal(pull.release({ x: 200, y: 500 }, false), false)
  pull.start(start, true)
  pull.move({ x: 200, y: 530 }, true)
  assert.equal(pull.move({ x: 200, y: 520 }, false), 0)
  assert.equal(pull.release({ x: 200, y: 510 }, true), false)
})
