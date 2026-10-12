import type { UserInfo } from '~/types/backend'

export function useAccount() {
  const user = useState<UserInfo | null>('account-user', () => null)
  const initialized = useState('account-initialized', () => false)
  const accountError = useState('account-error', () => '')
  const revision = useState('account-revision', () => 0)
  const api = useApi()
  const request = useRequestFetch()
  const loggedIn = computed(() => Boolean(user.value))
  async function refresh() {
    user.value = (await api<UserInfo>('/api/user/info')).data
    accountError.value = ''
  }
  async function init() {
    if (initialized.value) return
    initialized.value = true
    try {
      if ((await request<{ authenticated: boolean }>('/api/session')).authenticated) await refresh()
    }
    catch (error) { accountError.value = error instanceof Error ? error.message : 'Account unavailable.' }
  }
  async function login(email: string, password: string) {
    if (!password) throw new Error('Password is required.')
    if (new TextEncoder().encode(password).length > 72) throw new Error('Password must be at most 72 UTF-8 bytes.')
    const result = await api<{ info: UserInfo }>('/api/user/register', { method: 'POST', body: { type: 'email', accountId: email.trim(), email: email.trim(), password } })
    user.value = result.data.info
    accountError.value = ''
    revision.value++
  }
  async function logout() {
    await $fetch('/api/session', { method: 'DELETE', retry: 0 })
    user.value = null
    revision.value++
    await navigateTo('/account')
    clearNuxtData(key => /collection|chapter|payment/.test(key))
  }
  async function balance() {
    const data = (await api<{ balance: number }>('/api/user/balance')).data
    if (user.value) user.value = { ...user.value, balance: data.balance }
    return data.balance
  }
  return { user, loggedIn, accountError, revision, init, refresh, login, logout, balance }
}
