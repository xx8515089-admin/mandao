import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLibrary, resumeChapter, recentComics } from '../app/utils/library.ts'
import { contentError } from '../app/utils/contentError.ts'
import { comics } from '../app/data/comics.ts'

const comic = comics[0]!
const progress = (chapter: number, updatedAt = '2026-10-10T10:00:00.000Z') => ({
  chapter,
  updatedAt,
})

test('malformed storage never prevents rendering the bookshelf', () => {
  for (const raw of [null, '', 'broken-json', 'null', '[]', 'true', '42'])
    assert.deepEqual(parseLibrary(raw), { favorites: [], history: {} })
})

test('damaged entries are isolated, favorites deduplicate, and timestamps normalize', () => {
  const saved = parseLibrary(
    JSON.stringify({
      favorites: ['summer-breeze', 'summer-breeze', null, 1, '', '__proto__'],
      history: {
        'summer-breeze': progress(12, '2026-10-10T18:00:00+08:00'),
        'bad-date': progress(2, 'invalid-date'),
        'negative': progress(-1),
        'fraction': progress(1.2),
        'string': { chapter: '2', updatedAt: '2026-10-10' },
        'missing': null,
        'constructor': progress(2),
      },
    }),
  )
  assert.deepEqual(saved, {
    favorites: ['summer-breeze'],
    history: { 'summer-breeze': progress(12) },
  })
})

test('resume clamps old progress after chapter removal and disables unpublished comics', () => {
  assert.equal(resumeChapter(comic, progress(999)), comic.chapters)
  assert.equal(resumeChapter(comic, progress(0)), 1)
  assert.equal(resumeChapter(comic), 1)
  assert.equal(resumeChapter({ ...comic, chapters: 0 }, progress(1)), null)
})

test('removed latest comic does not hide the previous available reading entry', () => {
  const history = {
    removed: progress(1, '2026-10-10T12:00:00.000Z'),
    [comic.id]: progress(2),
    [comics[1]!.id]: progress(3, '2026-10-09T12:00:00.000Z'),
  }
  assert.deepEqual(
    recentComics(comics, history).map(item => item.id),
    [comic.id, comics[1]!.id],
  )
  assert.equal(recentComics([{ ...comic, chapters: 0 }], history).length, 0)
})

test('content not found remains 404 while request failures get a retryable error', () => {
  assert.equal(contentError({ statusCode: 404 }, '漫画').fatal, true)
  assert.equal(contentError({ statusCode: 404 }, '漫画').statusCode, 404)
  for (const error of [undefined, new Error('network'), { statusCode: 500 }, { statusCode: 408 }])
    assert.equal(contentError(error, '漫画').statusCode, 503)
  assert.equal(
    contentError({ statusCode: 500, message: 'internal backend details' }, '漫画').message,
    '漫画 is unavailable. Please try again.',
  )
})
