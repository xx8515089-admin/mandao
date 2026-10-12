import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mapComic } from '../app/utils/backendMapping.ts'
import { createComicPreview, selectComicPreview } from '../app/utils/comicPreview.ts'

test('navigation reuses display data without treating it as chapter or account authority', () => {
  const original = mapComic({ id: 101, title: 'Known title', image: 'https://example.com/cover.jpg', description: 'Known introduction', genres: [{ id: 3, genre: 'Action' }], is_collect: 1, chapters: [{ id: 9, number: 1, user_buy: 1 }] })
  const preview = selectComicPreview(createComicPreview(original, 'en:guest'), '101', 'en:guest')!
  assert.equal(preview.title, original.title)
  assert.equal(preview.coverUrl, original.coverUrl)
  assert.equal(preview.description, original.description)
  assert.deepEqual(preview.genreIds, original.genreIds)
  assert.equal(preview.chapterList, undefined)
  assert.equal(preview.collected, undefined)
  assert.equal(preview.chapters, 0)
  assert.equal(original.chapterList?.[0]?.readable, true, 'the source data must remain intact')
})

test('unrelated comics, languages, accounts and direct links do not reuse navigation data', () => {
  const preview = createComicPreview(mapComic({ id: 101, title: 'Known title' }), 'live:en:guest')
  assert.equal(selectComicPreview(preview, '102', 'live:en:guest'), undefined)
  for (const context of ['live:ja:guest', 'live:en:user1', 'mock:en:guest']) {
    assert.equal(selectComicPreview(preview, '101', context), undefined)
  }
  assert.equal(selectComicPreview(null, '101', 'live:en:guest'), undefined)
})
