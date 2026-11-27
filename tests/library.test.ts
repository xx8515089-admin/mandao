import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIBRARY_KEY, historyStorageKey, readModeHistory, parseLibrary, resumeChapter, recentComics, readingComicSnapshot, readingHistoryComic, historyResumeChapter, completeHistoryComic } from '../app/utils/library.ts'
import { contentError } from '../app/utils/contentError.ts'
import { comics } from '../app/data/comics.ts'

test('history merges old channels within each mode and does not restore deleted entries', () => {
  const rows = new Map<string, string>()
  const storage = {
    get length() { return rows.size },
    key: (index: number) => [...rows.keys()][index] ?? null,
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => rows.set(key, value),
  }
  rows.set(LIBRARY_KEY, JSON.stringify({ favorites: ['book'], history: { legacy: progress(1) } }))
  rows.set('mando-history-v2:["first",false]', JSON.stringify({ history: { book: progress(7), first: progress(1) } }))
  rows.set('mando-history-v2:["second",false]', JSON.stringify({ history: { book: progress(2, '2026-10-11T10:00:00.000Z') } }))
  rows.set('mando-history-v2:["first",true]', JSON.stringify({ history: { book: progress(4) } }))
  assert.deepEqual(readModeHistory(storage, false), { legacy: progress(1), first: progress(1), book: progress(2, '2026-10-11T10:00:00.000Z') })
  assert.deepEqual(readModeHistory(storage, true), { book: progress(4) })
  rows.set(historyStorageKey(false), '{"history":{}}')
  assert.deepEqual(readModeHistory(storage, false), {})
  assert.equal(readModeHistory(storage, true).book?.chapter, 4)
})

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

test('saved display metadata immediately produces history cards without live chapter or account state', () => {
  const saved = { ...progress(3), comic: readingComicSnapshot({ ...comic, collected: true, chapterList: [{ id: 'paid', number: 3, title: 'Paid', readable: true, coins: 50 }] }) }
  const local = readingHistoryComic(comic.id, saved)
  assert.equal(local.title, comic.title)
  assert.equal(local.coverUrl, comic.coverUrl)
  assert.deepEqual(local.genres, comic.genres)
  assert.equal(historyResumeChapter(local, saved), 3)
  assert.equal(local.chapterList, undefined)
  assert.equal(local.collected, undefined)
  assert.equal(Object.hasOwn(saved.comic, 'chapterList'), false)
  assert.equal(Object.hasOwn(saved.comic, 'collected'), false)
})

test('legacy history stays visible and resumable while metadata is missing', () => {
  const saved = progress(12)
  const local = readingHistoryComic('123', saved)
  assert.equal(local.title, '#123')
  assert.equal(local.cover, -1)
  assert.equal(local.chapters, 0, 'an unknown total must not be fabricated from the last read chapter')
  assert.equal(historyResumeChapter(local, saved), 12)
  const olderSnapshot = { ...saved, comic: { title: 'Existing local title', cover: -1, genres: [], status: 'Ongoing' as const } }
  assert.equal(readingHistoryComic('123', olderSnapshot).title, 'Existing local title')
  assert.equal(historyResumeChapter(readingHistoryComic('123', olderSnapshot), olderSnapshot), 12)
})

test('background enrichment preserves reading time and exact position, and persists only display data', () => {
  const saved = { ...progress(2), position: { scrollY: 430, pageIndex: 1, pageOffset: 0.5 } }
  const history = { [comic.id]: saved }
  const enriched = completeHistoryComic(history, comic.id, saved.updatedAt, comic)
  assert.deepEqual(enriched[comic.id], { ...saved, comic: readingComicSnapshot(comic) })
  assert.equal(Object.hasOwn(history[comic.id]!, 'comic'), false)
  const restored = parseLibrary(JSON.stringify({ history: enriched })).history
  assert.equal(restored[comic.id]?.comic?.chapters, comic.chapters)
  assert.deepEqual(restored[comic.id]?.position, saved.position)
})

test('late metadata cannot restore deleted history or overwrite newer reading records', () => {
  const old = progress(2)
  const deleted = {}
  assert.equal(completeHistoryComic(deleted, comic.id, old.updatedAt, comic), deleted)
  const newer = { [comic.id]: progress(8, '2026-10-16T10:00:00.000Z') }
  assert.equal(completeHistoryComic(newer, comic.id, old.updatedAt, comic), newer)
  const cached = { [comic.id]: { ...old, comic: readingComicSnapshot({ ...comic, title: 'Newer snapshot' }) } }
  assert.equal(completeHistoryComic(cached, comic.id, old.updatedAt, comic), cached)
  const untouched = { [comic.id]: old }
  assert.equal(completeHistoryComic(untouched, comic.id, old.updatedAt, { ...comic, id: 'wrong' }), untouched)
})
