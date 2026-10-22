import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mapComment } from '../app/utils/comments.ts'

test('anonymous comments never expose the returned author name or avatar', () => {
  const comment = mapComment({ id: 1, anonymity: 1, comment: 'A reader comment', user: { nickname: 'Private name', profile: 'https://example.test/avatar.png' } })
  assert.equal(comment.anonymous, true)
  assert.equal(comment.author, '')
  assert.equal(comment.avatar, undefined)
  assert.equal(comment.text, 'A reader comment')
})

test('comments preserve text and valid scores, while absent users and unsafe avatars remain optional', () => {
  const comment = mapComment({ id: 2, comment: 'First line\nSecond line', score: 4, user: { nickname: ' Reader ', profile: 'javascript:alert(1)' } })
  assert.equal(comment.id, '2')
  assert.equal(comment.author, 'Reader')
  assert.equal(comment.avatar, undefined)
  assert.equal(comment.score, 4)
  assert.equal(comment.text, 'First line\nSecond line')
  assert.equal(mapComment({ id: 3, score: 0 }).score, undefined)
  assert.equal(mapComment({ id: 4, user: null }).author, '')
  assert.throws(() => mapComment({ id: null }), /Invalid service response/)
})
