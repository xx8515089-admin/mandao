import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterComics, validChapter, normalizeQuery } from '../app/utils/catalog.ts'
import { comics } from '../app/data/comics.ts'

test('search, genre and publication status combine without discarding conditions', () => {
  assert.deepEqual(
    filterComics(comics, { search: ' blue sky ', genre: 'Slice of life', status: 'Completed' }).map(
      c => c.id,
    ),
    ['blue-postcard'],
  )
  assert.equal(filterComics(comics, { search: 'this-title-does-not-exist' }).length, 0)
  assert.equal(filterComics(comics, { search: '  a summer BY the sea ' })[0]?.id, 'summer-breeze')
  assert.equal(filterComics(comics, { search: 'Sci-fi' }).length, 2)
})

test('rankings sort a copy and preserve the catalog input', () => {
  const order = comics.map(c => c.id)
  const ranked = filterComics(comics, { sort: 'rating' })
  assert.ok(
    ranked.every((comic, index) => index === 0 || ranked[index - 1]!.rating >= comic.rating),
  )
  assert.deepEqual(
    comics.map(c => c.id),
    order,
  )
  assert.equal(filterComics(comics, { sort: 'updated' })[0]?.updatedAt, '2026-10-10')
})

test('chapter routing rejects missing, out-of-range and non-integer chapter IDs', () => {
  for (const value of [
    undefined,
    null,
    true,
    [],
    ['1'],
    {},
    '',
    '0',
    '-1',
    '1.5',
    'NaN',
    '37',
    'Infinity',
    '1e1',
    '0x10',
    ' 1 ',
    '01',
  ])
    assert.equal(validChapter(value, 36), null)
  assert.equal(validChapter('1', 36), 1)
  assert.equal(validChapter('36', 36), 36)
})

test('shared search URLs normalize unknown filters and repeated parameters', () => {
  assert.deepEqual(normalizeQuery({ genre: '不存在', status: [], sort: 'random', q: null }), {
    search: '',
    genre: 'All',
    status: 'All',
    sort: 'popular',
  })
  assert.deepEqual(
    normalizeQuery({
      genre: ['Sci-fi', 'Fantasy'],
      status: 'Completed',
      sort: 'rating',
      q: ['  星  ', '海'],
    }),
    {
      search: '星',
      genre: 'Sci-fi',
      status: 'Completed',
      sort: 'rating',
    },
  )
})
