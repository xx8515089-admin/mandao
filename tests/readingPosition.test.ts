import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseReadingPosition, readingAnchor, measuredReadingAnchor } from '../app/utils/readingPosition.ts'
import { parseLibrary } from '../app/utils/library.ts'

test('long chapters find the same position with logarithmic layout measurements', () => {
  const panels = Array.from({ length: 1024 }, (_, index) => ({ top: 55 + index * 1500, height: 1500 }))
  for (const y of [0, 20, 55, 1555, 178932, 1536020, 1600000]) {
    let reads = 0
    const result = measuredReadingAnchor(panels.length, (index) => {
      reads++
      return panels[index]!
    }, y)
    assert.deepEqual(result, readingAnchor(panels, y))
    assert.ok(reads <= 11, `${reads} layout reads`)
  }
})

test('reading positions survive storage with display metadata while old history remains valid', () => {
  const position = { chapterId: '501', scrollY: 1250, pageIndex: 1, pageOffset: 0.25, percent: 0.4 }
  const history = parseLibrary(JSON.stringify({ history: {
    comic: { chapter: 3, updatedAt: '2026-10-13', position, comic: { title: 'Saved comic', cover: -1, coverUrl: 'https://example.com/cover.jpg', genres: ['Action', 4], status: 'Completed', chapterList: ['must not persist'] } },
    old: { chapter: 2, updatedAt: '2026-10-12' },
  } })).history
  assert.deepEqual(history.comic?.position, position)
  assert.deepEqual(history.comic?.comic, { title: 'Saved comic', cover: -1, coverUrl: 'https://example.com/cover.jpg', genres: ['Action'], status: 'Completed' })
  assert.equal(history.old?.chapter, 2)
  assert.equal(history.old?.position, undefined)
})

test('invalid positions are discarded without discarding valid chapter history', () => {
  for (const scrollY of [-1, NaN, Infinity, '123']) assert.equal(parseReadingPosition({ scrollY }), undefined)
  assert.deepEqual(parseReadingPosition({ scrollY: 10, pageIndex: -1, pageOffset: 2, percent: Infinity }), { scrollY: 10 })
  const parsed = parseLibrary(JSON.stringify({ history: { comic: { chapter: 1, updatedAt: '2026-10-13', position: { scrollY: -10 } } } }))
  assert.equal(parsed.history.comic?.chapter, 1)
  assert.equal(parsed.history.comic?.position, undefined)
})

test('reading anchor preserves the panel and fraction across viewport size changes', () => {
  const saved = readingAnchor([{ top: 55, height: 1000 }, { top: 1055, height: 1200 }], 1355)
  assert.deepEqual(saved, { pageIndex: 1, pageOffset: 0.25 })
  // At half the image width, restore 25% through the same panel, not raw pixels.
  assert.equal(555 + 600 * saved.pageOffset!, 705)
  assert.deepEqual(readingAnchor([{ top: 55, height: 1000 }], 2000), { pageIndex: 0, pageOffset: 1 })
  assert.deepEqual(readingAnchor([], 200), {})
  assert.deepEqual(readingAnchor([{ top: 55, height: 1000 }], 0), {})
})
