import type { UserInfo } from '~/types/backend'
import { createSessionSignal, type SessionSignalState } from '~/utils/sessionSignal'

export function useSessionBinding() {
  const nuxt = useNuxtApp()
  const user = useState<UserInfo | null>('account-user', () => null)
  const sessionKey = useState<string | null>('account-session-key', () => null)
  const revision = useState('account-revision', () => 0)
  const initialized = useState('account-initialized', () => false)
  const accountError = useState('account-error', () => '')
  const syncRequested = useState('account-session-sync-request', () => 0)
  const confirmationRequired = useState('account-session-confirmation-required', () => false)
  const showNotice = useState('account-session-notice', () => false)
  const signalState = useState<SessionSignalState>('account-session-signal', () => ({ initialized: false, value: null }))
  function invalidate(message = '', recover = false) {
    user.value = null
    sessionKey.value = null
    initialized.value = false
    accountError.value = message
    revision.value++
    nuxt.runWithContext(() => clearNuxtData(key => /collection|chapter|payment/.test(key)))
    if (recover && import.meta.client) {
      confirmationRequired.value = true
      showNotice.value = true
      syncRequested.value++
    }
  }
  const signal = createSessionSignal({
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  }, signalState.value, () => {
    invalidate('Your account changed in another tab. Please confirm your action again.', true)
  }, () => typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)
  return {
    user, sessionKey, revision, initialized, accountError, syncRequested, confirmationRequired, showNotice, invalidate,
    checkSignal: () => import.meta.client && signal.check(),
    publish: () => {
      if (import.meta.client) signal.publish()
    },
  }
}
