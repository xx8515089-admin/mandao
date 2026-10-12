import { ApiError, checkEnvelope, type ApiEnvelope } from '~/utils/api'

export function useApi() {
  const config = useRuntimeConfig()
  const request = useRequestFetch()
  const { locale } = useLocale()
  const account = useState('account-user', () => null)
  const revision = useState('account-revision', () => 0)
  return async <T>(path: string, options: { method?: 'GET' | 'POST', query?: Record<string, unknown>, body?: Record<string, unknown> } = {}) => {
    const requestRevision = revision.value
    if (String(config.public.useMock) === 'true')
      throw new ApiError('Account and payment services are disabled in demo mode.')
    let result: ApiEnvelope<T>
    try {
      result = await request<ApiEnvelope<T>>(`${config.public.apiBase}${path}`, {
        ...options,
        query: { ...options.query, comics_language: locale.value === 'pt-BR' ? 'pt' : locale.value },
        timeout: 20000, retry: 0,
      })
    }
    catch (error: unknown) {
      const response = error as { data?: { data?: { message?: string }, statusMessage?: string } }
      throw new ApiError(response.data?.data?.message || response.data?.statusMessage || 'Service unavailable. Please try again.', -503)
    }
    if (requestRevision !== revision.value) throw new ApiError('Your account changed. Please try again.')
    if (result.code === -401 && account.value) {
      account.value = null
      revision.value++
    }
    return checkEnvelope(result)
  }
}
