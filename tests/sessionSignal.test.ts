import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSessionSignal, SESSION_SIGNAL_KEY, type SessionSignalState } from '../app/utils/sessionSignal.ts'

function tabs() {
  const stored = new Map<string, string>()
  const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => { stored.set(key, value) },
  }
  let next = 0
  const create = () => {
    const state: SessionSignalState = { initialized: false, value: null }
    const events: string[] = []
    const signal = createSessionSignal(storage, state, () => {
      events.push('invalidate-before-recovery')
    }, () => `change-${++next}`)
    signal.check()
    return { signal, state, events }
  }
  return { stored, storage, create }
}

test('a suspended tab detects account changes before its next operation without waiting for a storage event', () => {
  const f = tabs()
  const a = f.create()
  const b = f.create()
  b.signal.publish()
  assert.equal(a.signal.check(), true)
  assert.deepEqual(a.events, ['invalidate-before-recovery'])
  assert.equal(a.signal.check(), false, 'repeated checks do not repeatedly restore the same account')
  assert.deepEqual(b.events, [], 'the publishing tab keeps its explicitly accepted account')
})

test('membership and sign-out broadcasts use only non-sensitive change markers', () => {
  const f = tabs()
  const a = f.create()
  const b = f.create()
  a.signal.publish()
  assert.equal(b.signal.check(), true)
  a.signal.publish()
  assert.equal(b.signal.check(), true)
  assert.equal(f.stored.size, 1)
  assert.equal(f.stored.get(SESSION_SIGNAL_KEY), 'change-2')
  assert.deepEqual(b.events, ['invalidate-before-recovery', 'invalidate-before-recovery'])
})

test('removing shared storage invalidates old observed state, while denied storage leaves server matching authoritative', () => {
  const f = tabs()
  const a = f.create()
  a.signal.publish()
  const b = f.create()
  f.stored.clear()
  assert.equal(b.signal.check(), true)
  const disabled = createSessionSignal({
    getItem: () => { throw new Error('Storage blocked') },
    setItem: () => { throw new Error('Storage blocked') },
  }, { initialized: false, value: null }, () => assert.fail('no unverified account is adopted'), () => 'opaque-marker')
  assert.equal(disabled.check(), false)
  assert.doesNotThrow(() => disabled.publish())
})
