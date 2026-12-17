import { ApiError, checkEnvelope, type ApiEnvelope } from '~/utils/api'
import { isVisitDetail } from '~~/shared/guestVisit'

export function useApi(scope: 'backend' | 'auth' = 'backend') {
  const config = useRuntimeConfig()
  const request = useRequestFetch()
  const { locale } = useLocale()
  const { $entry, $nsfwEnabled, $guestUuid } = useNuxtApp()
  const binding = useSessionBinding()
  const { user: account, revision, sessionKey } = binding
  return async <T>(path: string, options: { method?: 'GET' | 'POST', query?: Record<string, unknown>, body?: Record<string, unknown> } = {}) => {
    if (String(config.public.useMock) === 'true')
      throw new ApiError('Account and payment services are disabled in demo mode.')
    if (binding.checkSignal()) throw new ApiError('Your account changed. Please confirm your action again.', -409, true)
    const requestRevision = revision.value
    const requestKey = sessionKey.value
    const login = path === '/api/user/register' || (scope === 'auth' && path === '/google')
    let result: ApiEnvelope<T>
    try {
      result = await request<ApiEnvelope<T>>(`${scope === 'auth' ? '/api/auth' : config.public.apiBase}${path}`, {
        ...options,
        headers: {
          ...(requestKey && !login ? { 'X-Mando-Session': requestKey } : {}),
          ...(login || isVisitDetail(path) ? { 'X-UUID': $guestUuid() } : {}),
        },
        query: {
          ...options.query, comics_language: locale.value === 'pt-BR' ? 'pt' : locale.value,
          mandoChannel: $entry.effectiveChannel.value || undefined, mandoContentMode: $nsfwEnabled.value ? '1' : '0',
        },
        timeout: scope === 'auth' ? 45000 : 20000, retry: 0,
      })
    }
    catch (error: unknown) {
      const response = error as { data?: { data?: { message?: string }, statusMessage?: string } }
      throw new ApiError(response.data?.data?.message || response.data?.statusMessage || 'Service unavailable. Please try again.', -503)
    }
    // After transmission the result can be financially ambiguous. Do not label
    // a discarded response as a request that was rejected before reaching buy.
    if (binding.checkSignal() || requestRevision !== revision.value) throw new ApiError('Your account changed. Please confirm your action again.')
    if (result.code === -401 && account.value) {
      binding.invalidate('Please sign in to continue.')
      binding.publish()
    }
    if (result.code === -409) binding.invalidate('Your account changed. Please confirm your action again.', true)
    return checkEnvelope(result)
  }
}
