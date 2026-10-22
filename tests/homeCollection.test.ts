import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHomeCollectionSnapshot, selectHomeCollection, homeCollectionPath } from '../app/utils/homeCollection.ts'
import { mapComic } from '../app/utils/backendMapping.ts'

test('more pages display passed titles and lists without looking up or substituting data', () => {
  const comics = [mapComic({ id: 101 }), mapComic({ id: 102 })]
  const snapshot = createHomeCollectionSnapshot({ id: '2-25', title: 'Ranking', groupId: '2', source: 'rank', comics }, 'en-user1')
  comics.reverse()
  const collection = selectHomeCollection(snapshot, '2-25', 'en-user1')!
  assert.equal(collection.title, 'Ranking')
  assert.equal(collection.groupId, '2')
  assert.deepEqual(collection.comics.map(comic => comic.id), ['101', '102'], 'preserve click-time order even for ranking data')
  assert.equal(selectHomeCollection(snapshot, '3-25', 'en-user1'), undefined)
  assert.equal(selectHomeCollection(snapshot, '2-25', 'ja-user1'), undefined)
  assert.equal(selectHomeCollection(snapshot, '2-25', 'en-user2'), undefined)
  assert.equal(selectHomeCollection(null, '2-25', 'en-user1'), undefined)
  const empty = createHomeCollectionSnapshot({ id: 'empty', title: 'Empty', source: 'init', comics: [] }, 'en-user1')
  assert.deepEqual(selectHomeCollection(empty, 'empty', 'en-user1')?.comics, [])
  assert.equal(homeCollectionPath('2-25'), '/more/2-25')
})
