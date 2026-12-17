import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkEnvelope, ApiError, apiId } from '../app/utils/api.ts'
import { mapComic, mapComicPage, mapDetail, mapChapter, safeImage } from '../app/utils/backendMapping.ts'

test('business errors remain failures under HTTP 200, and structured sign-in data survives', () => {
  const result = { code: 0, data: { rewards: [], signinInfo: { todaySignin: true, continuousSignin: 3 } } }
  assert.equal(checkEnvelope(result), result)
  for (const code of [-401, -101, -102, -404, -429, 200]) {
    assert.throws(() => checkEnvelope({ code, message: 'Denied', data: null }), (error: unknown) => error instanceof ApiError && error.code === code)
  }
  assert.throws(() => checkEnvelope({ code: 500, msg: 'SQL password=secret', data: null }), /Service temporarily unavailable/)
  assert.throws(() => checkEnvelope({ code: -1, msg: 'Invalid product', data: null }), /Invalid product/)
})

test('JSON IDs use safe positive integers without narrowing to 32 bits', () => {
  assert.equal(apiId('6376'), 6376)
  assert.equal(apiId('4294967296'), 4294967296)
  for (const value of ['', 'abc', 0, -1, 1.5, '9007199254740993']) assert.throws(() => apiId(value), /Invalid content ID/)
})

test('catalog pagination supports the outer totality while preferring data.totality including zero', () => {
  assert.equal(mapComicPage({ code: 0, data: { list: [{ id: 1 }] }, totality: 1779 }).total, 1779)
  assert.equal(mapComicPage({ code: 0, data: { list: [], totality: 0 }, totality: 99 }).total, 0)
  assert.equal(mapComicPage({ code: 0, data: { list: [], totality: 388 }, totality: 1779 }).total, 388)
  assert.deepEqual(mapComicPage({ code: 0, data: {} }), { list: [], total: 0 })
})

test('live comic and chapter IDs remain distinct from their reading positions', () => {
  const comic = mapDetail({ id: 6376, title: 'Oath Breaker', score: 5, state: 0, is_collect: 1, chapters: [
    { id: 236976, number: 3, title: 'Paid chapter', user_buy: 0, coin: 50 },
    { id: 236974, number: 1, title: 'Prologue', image: 'https://cdn.example.com/chapter-cover.webp', date: '2026-10-12', user_buy: 1 },
    { id: 236975, number: 1.5, title: 'Special', user_buy: 1 },
  ] })
  assert.equal(comic.chapters, 3)
  assert.deepEqual(comic.chapterList?.map(ch => ch.id), ['236974', '236975', '236976'])
  assert.equal(comic.chapterList?.[2]?.readable, false)
  assert.equal(comic.chapterList?.[0]?.coverUrl, 'https://cdn.example.com/chapter-cover.webp')
  assert.equal(comic.chapterList?.[0]?.date, '2026-10-12')
  assert.equal(comic.chapterList?.[0]?.title, 'Prologue')
  assert.equal(comic.rating, 10)
  assert.equal(comic.collected, true)
  assert.equal(mapComic({ id: 1 }).cover, -1)
  assert.equal(mapComic({ id: 1 }).chapters, 0)
})

test('reader decodes serialized pages and rejects malformed or unsafe URLs', () => {
  assert.deepEqual(mapChapter({ id: 236974, pages: '["https://cdn.example.com/1.webp","https://cdn.example.com/2.webp"]' }, 1).pages, ['https://cdn.example.com/1.webp', 'https://cdn.example.com/2.webp'])
  for (const pages of ['bad json', '{}', '[42]', '["javascript:alert(1)"]']) assert.throws(() => mapChapter({ pages }, 1))
  assert.deepEqual(mapChapter({ pages: '[]' }, 1).pages, [])
  assert.equal(safeImage('javascript:alert(1)'), undefined)
})

test('animated covers and chapter pages keep the original CDN resource and query', () => {
  for (const file of ['cover.gif', 'cover.webp', 'cover.apng', 'image']) {
    const path = `//cdn.example.test/${file}?signature=abc%2B123`
    assert.equal(mapComic({ id: 1, image: path }).coverUrl, `https:${path}`)
    assert.deepEqual(mapChapter({ pages: JSON.stringify([path]) }, 1).pages, [`https:${path}`])
  }
})

test('chapter login requirements remain separate from purchase access', () => {
  const comic = mapDetail({ id: 1, chapters: [
    { id: 11, number: 1, is_login: 0, user_buy: 0 },
    { id: 12, number: 2, is_login: 1, user_buy: 1 },
    { id: 13, number: 3, user_buy: 0 },
  ] })
  assert.deepEqual(comic.chapterList?.map(chapter => chapter.requiresLogin), [false, true, false])
  assert.deepEqual(comic.chapterList?.map(chapter => chapter.readable), [false, true, false])
})
