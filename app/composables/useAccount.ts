import type { UserInfo } from '~/types/backend'
import { validateAuthPassword } from '~/utils/emailAuth'
import { ApiError } from '~/utils/api'
import { loginFields } from '~~/shared/entryAttribution'

interface Session { authenticated: boolean, sessionKey: string | null }
interface Login { info: UserInfo, sessionKey: string }

export function useAccount() {
  const binding = useSessionBinding()
  const { user, initialized, accountError, revision, sessionKey } = binding
  const api = useApi()
  const authApi = useApi('auth')
  const { $entry } = useNuxtApp()
  const request = useRequestFetch()
  const loggedIn = computed(() => Boolean(user.value))
  const isMember = computed(() => user.value?.member === 1)
  async function refresh() {
    const previous = user.value
    const info = (await api<UserInfo>('/api/user/info')).data
    user.value = info
    accountError.value = ''
    // Payment success can change entitlements without changing the cookie.
    // Other tabs must re-evaluate their account before another paid action.
    if (previous && (String(previous.id) !== String(info.id) || previous.member !== info.member)) {
      revision.value++
      binding.publish()
    }
  }
  async function init() {
    if (initialized.value) return
    initialized.value = true
    const version = revision.value
    try {
      const session = await request<Session>('/api/session', { retry: 0, timeout: 8000 })
      if (binding.checkSignal() || version !== revision.value) return
      if (session.authenticated && session.sessionKey) {
        sessionKey.value = session.sessionKey
        await refresh()
      }
      else {
        user.value = null
        sessionKey.value = null
      }
    }
    catch (error) {
      if (version === revision.value) accountError.value = error instanceof Error ? error.message : 'Account unavailable.'
    }
  }
  function sessionChanged(): never {
    throw new ApiError('Your account changed. Please confirm your action again.', -409, true)
  }
  async function authAction<T>(action: () => Promise<T>): Promise<T> {
    if (binding.checkSignal()) return sessionChanged()
    const version = revision.value
    const key = sessionKey.value
    const run = () => {
      if (binding.checkSignal() || version !== revision.value || key !== sessionKey.value) return sessionChanged()
      return action()
    }
    // Serialize all browser operations that can replace/delete the auth cookie.
    return import.meta.client && navigator.locks
      ? navigator.locks.request('mando-auth-session', run)
      : run()
  }
  function acceptLogin(data: Login) {
    if (!data?.info || !data.sessionKey) throw new Error('Sign in failed. Please try again.')
    user.value = data.info
    sessionKey.value = data.sessionKey
    initialized.value = true
    accountError.value = ''
    binding.confirmationRequired.value = false
    binding.showNotice.value = false
    $entry.acceptLoginChannel(data.info.channelId)
    revision.value++
    binding.publish()
  }
  async function login(email: string, password: string, fields = loginFields($entry.currentAttribution())) {
    validateAuthPassword(password)
    return authAction(async () => {
      const result = await api<Login>('/api/user/register', { method: 'POST', body: { type: 'email', accountId: email.trim(), email: email.trim(), password, ...fields } })
      acceptLogin(result.data)
    })
  }
  async function loginGoogle(accessToken: string, nonce: string, fields = loginFields($entry.currentAttribution())) {
    return authAction(async () => {
      const result = await authApi<Login>('/google', { method: 'POST', body: { accessToken, nonce, ...fields } })
      acceptLogin(result.data)
    })
  }
  function clearAccount() {
    binding.invalidate()
    binding.showNotice.value = false
    binding.publish()
  }
  async function removeSession(key: string | null, version: number) {
    if (binding.checkSignal() || revision.value !== version || sessionKey.value !== key) return sessionChanged()
    const result = await request<Session & { code?: number, requestRejected?: boolean }>('/api/session', {
      method: 'DELETE', retry: 0, headers: key ? { 'X-Mando-Session': key } : undefined,
    })
    if (result.code === -409) {
      binding.invalidate('Your account changed. Please confirm your action again.', true)
      throw new ApiError('Your account changed. Please confirm your action again.', -409, result.requestRejected === true)
    }
    if (binding.checkSignal() || revision.value !== version) throw new ApiError('Your account changed. Please confirm your action again.')
  }
  async function logout() {
    return authAction(async () => {
      await removeSession(sessionKey.value, revision.value)
      clearAccount()
      await navigateTo('/account')
    })
  }
  async function deleteAccount() {
    return authAction(async () => {
      const key = sessionKey.value
      const version = revision.value
      const result = await api<boolean>('/api/user/logout', { method: 'POST' })
      if (result.data !== true) throw new Error('Your account could not be deleted. Please try again.')
      // Only this unchanged session may be removed after deletion succeeds.
      await removeSession(key, version)
      clearAccount()
      await navigateTo('/account')
    })
  }
  async function balance() {
    const data = (await api<{ balance: number }>('/api/user/balance')).data
    if (user.value) user.value = { ...user.value, balance: data.balance }
    return data.balance
  }
  return { user, loggedIn, isMember, accountError, revision, init, refresh, login, loginGoogle, logout, deleteAccount, balance }
}
