import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accountDestinations, loginChapterTarget, loginReturnTo, parseSheets, readerPurchaseBackSteps, readerUnlockComic, sheetAfterLogin, unlockChapterPosition } from '../app/utils/sheets.ts'

test('sheet deep links preserve nested flows', () => {
  assert.deepEqual(parseSheets('premium.login.email.reset'), ['premium', 'login', 'email', 'reset'])
  assert.deepEqual(parseSheets('feedback.category'), ['feedback', 'category'])
  assert.deepEqual(parseSheets('comments.login.email'), ['comments', 'login', 'email'])
  assert.deepEqual(parseSheets('chapters.unlock.coins.login.email'), ['chapters', 'unlock', 'coins', 'login', 'email'])
})

test('unlock targets accept only one positive, safe chapter position', () => {
  assert.equal(unlockChapterPosition('12'), 12)
  for (const input of [undefined, ['1'], '0', '-1', '1.2', '1e3', 'Infinity', '9007199254740992', '1/2']) {
    assert.equal(unlockChapterPosition(input), undefined)
  }
})

test('only a purchase for the currently displayed reader chapter exits the reader', () => {
  assert.equal(readerUnlockComic('/read/10/5', 5), '10')
  assert.equal(readerUnlockComic('/read/10/5/', 5), '10')
  assert.equal(readerUnlockComic('/read/10/4', 5), undefined)
  assert.equal(readerUnlockComic('/comic/10', 5), undefined)
  assert.equal(readerUnlockComic('/read/10/5', undefined), undefined)
})

test('cancel returns to reading history and skips the locked reader entry under a stacked sheet', () => {
  const reader = '/read/10/5'
  assert.equal(readerPurchaseBackSteps(reader, '/bookshelf?tab=recent', null), 1)
  assert.equal(readerPurchaseBackSteps(reader, '/read/10/4', null), 1)
  assert.equal(readerPurchaseBackSteps(reader, `${reader}/?source=history#top`, '/history'), 2)
  assert.equal(readerPurchaseBackSteps(reader, null, null), 0)
  assert.equal(readerPurchaseBackSteps(reader, reader, null), 0)
  assert.equal(readerPurchaseBackSteps(reader, reader, `${reader}?sheet=chapters`), 0)
  assert.equal(readerPurchaseBackSteps(reader, '//example.com/', null), 0)
})

test('invalid sheet query strings cannot render partial or arbitrary panels', () => {
  for (const input of [undefined, ['login'], {}, '__proto__', 'login.unknown', '', Array(9).fill('login').join('.')]) {
    assert.deepEqual(parseSheets(input), [])
  }
})

test('login continuation accepts only the supported account destinations', () => {
  for (const destination of accountDestinations) assert.equal(loginReturnTo(destination), destination)
  for (const input of [undefined, ['/account/coins'], {}, 'https://example.com', '//example.com', '/\\example.com', '/account/orders?sheet=login', '/account/../payment/result', 'javascript:alert(1)', '/recharge']) {
    assert.equal(loginReturnTo(input), undefined)
  }
})

test('chapter login keeps the clicked position, not the currently displayed reader chapter', () => {
  assert.deepEqual(loginChapterTarget('/comic/10', '3'), { comicId: '10', position: 3 })
  assert.deepEqual(loginChapterTarget('/read/10/1', '2'), { comicId: '10', position: 2 })
  assert.deepEqual(loginChapterTarget('/read/10/2', '2'), { comicId: '10', position: 2 })
  for (const position of [undefined, ['2'], '0', '-1', '1.5', '9007199254740992']) {
    assert.equal(loginChapterTarget('/read/10/1', position), undefined)
  }
  for (const path of ['/account', '/account/orders', 'https://example.com/comic/10', '/comic/10/2', '/read/10', '/read/10/0', '/read/10/1/extra']) {
    assert.equal(loginChapterTarget(path, '2'), undefined)
  }
})

test('chapter login completion replaces auth without duplicate unlocks or a route back into signed-in auth', () => {
  assert.deepEqual(sheetAfterLogin(['login', 'email'], 'unlock'), ['unlock'])
  assert.deepEqual(sheetAfterLogin(['chapters', 'login', 'email'], 'unlock'), ['chapters', 'unlock'])
  assert.deepEqual(sheetAfterLogin(['chapters', 'unlock', 'login', 'email'], 'unlock'), ['chapters', 'unlock'])
  assert.deepEqual(sheetAfterLogin(['chapters', 'login'], 'premium'), ['chapters', 'premium'])
  assert.deepEqual(sheetAfterLogin(['unlock', 'login', 'email', 'reset'], 'premium'), ['unlock', 'premium'])
  assert.deepEqual(sheetAfterLogin(['login', 'email'], 'login'), ['login'])
})
