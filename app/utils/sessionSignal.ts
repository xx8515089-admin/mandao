export const SESSION_SIGNAL_KEY = 'mando-account-change-v1'
export interface SessionSignalState { initialized: boolean, value: string | null }

// This contains only a random change marker, never an account ID or token.
// Check synchronously before mutations as a suspended tab may not yet have
// received its storage event. The server session fingerprint remains the guard
// when browser storage is unavailable.
export function createSessionSignal(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  state: SessionSignalState,
  changed: () => void,
  identifier: () => string,
) {
  return {
    check() {
      let value: string | null
      try {
        value = storage.getItem(SESSION_SIGNAL_KEY)
      }
      catch { return false }
      if (!state.initialized) {
        state.initialized = true
        state.value = value
        return false
      }
      if (state.value === value) return false
      state.value = value
      changed()
      return true
    },
    publish() {
      const value = identifier()
      state.initialized = true
      state.value = value
      try {
        storage.setItem(SESSION_SIGNAL_KEY, value)
      }
      catch { /* Server-side session matching still protects requests. */ }
    },
  }
}
