import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HOME_STYLE_LAYOUTS, mapHomeModules, mapHomeWeek, normalizeHomeStyle, orderHomeModules, resolveHomeLayout, resolveHomeSource } from '../app/utils/homeLayout.ts'

test('only style 1 with an empty module title uses the first-block carousel', () => {
  for (const style of [1, '1', ' 1 ']) {
    for (const title of [undefined, null, '', '  ']) assert.equal(resolveHomeLayout(style, title), 'hero')
    assert.equal(resolveHomeLayout(style, 'Staff Picks'), 'rail')
  }
  assert.equal(resolveHomeLayout(undefined, ''), 'rail')
  assert.equal(resolveHomeLayout(2, ''), 'grid')
  assert.equal(resolveHomeLayout(99, ''), 'rail')
  for (const value of [null, '', 'wide', -1, 1.5, {}, NaN]) assert.equal(normalizeHomeStyle(value), null)
  for (const [style, layout] of Object.entries(HOME_STYLE_LAYOUTS)) assert.equal(resolveHomeLayout(style, 'A title'), layout)
})

test('ranking and weekday modules use their own endpoints even when init comics are empty or stale', () => {
  const modules = mapHomeModules([{ module: [
    { id: 1, style: 3, title: 'Popular', comics: [{ id: 999 }] },
    { id: 2, style: '6', title: 'Daily updates', comics: [] },
    { id: 3, style: 1, title: 'Empty ordinary module', comics: [] },
  ] }])
  assert.equal(resolveHomeSource(1), 'init')
  assert.equal(resolveHomeSource(99), 'init')
  assert.equal(resolveHomeSource('3'), 'rank')
  assert.equal(resolveHomeSource('6'), 'week')
  assert.deepEqual(modules.slice(0, 2).map(module => ({ layout: module.layout, source: module.source, comics: module.comics })), [
    { layout: 'ranked', source: 'rank', comics: [] },
    { layout: 'weekly', source: 'week', comics: [] },
  ])
  assert.deepEqual(orderHomeModules(modules).map(module => module.id), ['0-1', '0-2'], 'endpoint modules stay mounted for loading, retry and empty states')
})

test('weekly data keeps Monday through Sunday separate and preserves each day order', () => {
  const days = mapHomeWeek({
    7: [{ id: 701 }],
    2: [{ id: 202 }, { id: 101 }],
    1: [{ id: 101 }, { id: 102 }],
    4: [],
  })
  assert.deepEqual(days.map(item => item.day), [1, 2, 3, 4, 5, 6, 7])
  assert.deepEqual(days.map(item => item.comics.map(comic => comic.id)), [
    ['101', '102'], ['202', '101'], [], [], [], [], ['701'],
  ], 'a comic configured on two days must appear on both days')
  assert.ok(mapHomeWeek(null).every(item => item.comics.length === 0))
  assert.equal(mapHomeWeek(undefined).length, 7)
})

test('live English weekday keys map to the correct days without hiding empty days', () => {
  const days = mapHomeWeek({
    monday: [{ id: 3890 }, { id: 3891 }],
    tuesday: [{ id: 3890 }],
    wednesday: [],
    thursday: [{ id: 4004 }],
    friday: [],
    saturday: [{ id: 6006 }],
    sunday: [{ id: 7007 }],
    3: [{ id: 9999 }],
  })
  assert.deepEqual(days.map(item => item.comics.map(comic => comic.id)), [
    ['3890', '3891'], ['3890'], [], ['4004'], [], ['6006'], ['7007'],
  ], 'an explicitly empty English day must not be replaced by a numeric compatibility field')
})

test('mapping preserves module style and title instead of inheriting a title before layout resolution', () => {
  const modules = mapHomeModules([{ id: 10, title: 'Discover group', module: [
    { id: 1, style: 2, title: ' Grid ', comics: [{ id: 101 }] },
    { id: 2, style: '1', title: null, comics: [{ id: 201 }, { id: 202 }, { id: 203 }, { id: 204 }] },
    { id: 3, style: 1, title: 'Staff Picks', comics: [{ id: 301 }] },
    { id: 4, style: 1, title: '', comics: [] },
    { id: 5, style: 'new-style', title: 'Future module', comics: [{ id: 501 }] },
  ] }])
  assert.equal(modules[0]?.title, 'Grid')
  assert.equal(modules[1]?.title, '')
  assert.equal(modules[1]?.groupTitle, 'Discover group')
  assert.equal(modules[1]?.style, 1)
  assert.equal(modules[1]?.layout, 'hero')
  assert.deepEqual(modules[1]?.comics.map(comic => comic.id), ['201', '202', '203', '204'])
  assert.deepEqual(orderHomeModules(modules).map(module => module.id), ['10-2', '10-1', '10-3', '10-5'])
  assert.deepEqual(modules.map(module => module.id), ['10-1', '10-2', '10-3', '10-4', '10-5'])
  assert.deepEqual(mapHomeModules(undefined), [])
})
