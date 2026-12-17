import type { UserInfo } from '~/types/backend'
import { createSessionSignal, type SessionSignalState } from '~/utils/sessionSignal'

const profileCacheKey = 'mando-account-profile-v1'
type ProfilePreview = Pick<UserInfo, 'nickname' | 'profile' | 'type'>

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
  const profilePreview = useState<ProfilePreview | null>('account-profile-preview', () => null)
  function readProfile() {
    try {
      return JSON.parse(localStorage.getItem(profileCacheKey) || 'null') as { sessionKey: string, profile: ProfilePreview } | null
    }
    catch { return null }
  }
  function syncProfile() {
    if (!import.meta.client) return
    const key = sessionKey.value
    if (key && user.value) {
      const { nickname, profile, type } = user.value
      const preview = { nickname, profile, type }
      profilePreview.value = preview
      try {
        localStorage.setItem(profileCacheKey, JSON.stringify({ sessionKey: key, profile: preview }))
      }
      catch { /* The account still works without local storage. */ }
      return
    }
    const saved = key ? readProfile() : null
    profilePreview.value = saved?.sessionKey === key ? saved?.profile ?? null : null
  }
  function invalidate(message = '', recover = false) {
    const key = sessionKey.value
    if (import.meta.client && key && readProfile()?.sessionKey === key) {
      try {
        localStorage.removeItem(profileCacheKey)
      }
      catch { /* Session invalidation still applies in memory. */ }
    }
    profilePreview.value = null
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
    user, sessionKey, revision, initialized, accountError, syncRequested, confirmationRequired, showNotice, profilePreview, syncProfile, invalidate,
    checkSignal: () => import.meta.client && signal.check(),
    publish: () => {
      if (import.meta.client) signal.publish()
    },
  }
}
