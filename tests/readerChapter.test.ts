import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadReadingChapter } from '../app/utils/readerChapter.ts'
import { ApiError } from '../app/utils/api.ts'
import type { Chapter, Comic } from '../app/types/comic.ts'

const detail = { chapterList: [{ id: '501' }, { id: '502' }] } as Comic
const chapter: Chapter = { id: '502', number: 2, title: 'Chapter 2', pages: ['https://example.test/page.webp'], demo: false }

test('continue reading requests images by saved chapter ID without waiting for a directory', async () => {
  const result = await loadReadingChapter(2, '502', () => {
    assert.fail('a complete local record must not request comic details')
  }, async (id, position) => {
    assert.equal(id, '502')
    assert.equal(position, 2)
    return chapter
  })
  assert.equal(result, chapter)
})

test('legacy records resolve chapter IDs from details, while loaded directories take precedence over old IDs', async () => {
  let details = 0
  const getComic = async () => {
    details++
    return detail
  }
  const getChapter = async (id: string) => {
    assert.equal(id, '502')
    return chapter
  }
  await loadReadingChapter(2, undefined, getComic, getChapter)
  assert.equal(details, 1)
  await loadReadingChapter(2, 'old', getComic, getChapter, detail)
  assert.equal(details, 1)
})

test('removed saved IDs fall back once to the current directory', async () => {
  const requests: string[] = []
  const result = await loadReadingChapter(2, 'old', async () => detail, async (id) => {
    requests.push(id)
    if (id === 'old') throw new ApiError('Removed', -404)
    return chapter
  })
  assert.equal(result, chapter)
  assert.deepEqual(requests, ['old', '502'])
})

test('saved IDs still enforce server login/payment errors without directory requests or automatic retries', async () => {
  for (const code of [-401, -101, -503]) {
    const failure = new ApiError('Access denied or unavailable', code)
    await assert.rejects(loadReadingChapter(2, '502', () => {
      assert.fail('access and network errors do not need a directory')
    }, async () => { throw failure }), error => error === failure)
  }
})

test('invalid chapter positions do not request images and unchanged missing IDs do not retry', async () => {
  await assert.rejects(loadReadingChapter(3, undefined, async () => detail, () => {
    assert.fail('missing chapter must not request images')
  }), (error: unknown) => error instanceof ApiError && error.code === -404)
  let requests = 0
  await assert.rejects(loadReadingChapter(2, '502', async () => detail, async () => {
    requests++
    throw new ApiError('Removed', -404)
  }))
  assert.equal(requests, 1)
})
