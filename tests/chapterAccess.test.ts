import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chapterGate, chapterIsLocked } from '../app/utils/chapterAccess.ts'
import type { ChapterSummary } from '../app/types/comic.ts'

const paid: ChapterSummary = { id: '102', number: 2, title: 'Chapter 2', coins: 50, readable: false, requiresLogin: true }

test('membership overrides a stale unpurchased flag for both lock icons and navigation', () => {
  for (const automatic of [false, true]) {
    assert.equal(chapterGate(paid, true, true, automatic), undefined)
    assert.equal(chapterIsLocked(paid, true), false)
  }
  assert.equal(paid.readable, false, 'membership must not permanently mark a chapter as individually purchased')
  assert.equal(chapterIsLocked(paid, false), true, 'expired membership restores the original chapter access')
})

test('nonmembers retain login, manual purchase, auto unlock and individually purchased access', () => {
  assert.equal(chapterGate(paid, false, false, false), 'login')
  assert.equal(chapterGate(paid, true, false, false), 'unlock')
  assert.equal(chapterGate(paid, true, false, true), undefined)
  const purchased = { ...paid, readable: true }
  assert.equal(chapterIsLocked(purchased, false), false)
  assert.equal(chapterGate(purchased, true, false, false), undefined)
  assert.equal(chapterGate({ ...paid, coins: 0, requiresLogin: false }, false, false, false), undefined)
})
