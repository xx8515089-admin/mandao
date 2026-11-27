import { createRequestCache } from '~/utils/requestCache'
import { attributionKeys, entryMode, entryValue, readAttribution, type Attribution } from '~~/shared/entryAttribution'
import type { RouteLocationRaw } from 'vue-router'

// Per Nuxt app (per SSR request): only coalesce concurrent initialization calls.
export default defineNuxtPlugin({
  name: 'comics-init',
  setup(nuxt) {
    const url = useRequestURL()
    const incoming = readAttribution(url.searchParams)
    const options = { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' as const, path: '/' }
    // Cookies make the saved channel and mode available to the first SSR request.
    const channelCookie = useCookie<string | null>('mando-channel', { ...options, decode: decodeURIComponent })
    const channel = ref(channelCookie.value || null)
    const savedMode = useCookie<boolean>('mando-nsfw', { ...options, default: () => false })
    const stored: Attribution = { channelId: channel.value || null, fbclid: null, facebookPixelCode: null }
    if (import.meta.client) {
      try {
        for (const key of attributionKeys) stored[key] = entryValue(localStorage.getItem(key)) || stored[key]
      }
      catch { /* Cookie-backed preferences still work without local storage. */ }
    }
    // A response for the next document can change the cookie before this reader unloads.
    // Keep the displayed catalog mode local to this visit and persist explicit changes.
    const nsfwEnabled = ref(entryMode(url.searchParams.get('comics'), !!incoming.channelId && !stored.channelId, savedMode.value === true))
    watch(nsfwEnabled, (mode) => {
      savedMode.value = mode
    }, { immediate: true, flush: 'sync' })
    function remember(key: keyof Attribution, value: string) {
      let saved = key === 'channelId' ? stored.channelId || value : value
      if (import.meta.client) {
        try {
          const existing = entryValue(localStorage.getItem(key))
          if (key === 'channelId' && existing) saved = existing
          else if (saved !== existing) localStorage.setItem(key, saved)
        }
        catch { /* Keep the attribution for this visit. */ }
      }
      stored[key] = saved
      if (key === 'channelId') {
        channel.value = saved
        channelCookie.value = saved
      }
    }
    for (const key of attributionKeys) {
      const value = incoming[key] || stored[key]
      if (value) remember(key, value)
    }
    const router = useRouter()
    const currentAttribution = () => import.meta.client ? readAttribution(new URL(window.location.href).searchParams) : incoming
    const routeChannel = ref(incoming.channelId)
    if (import.meta.client) {
      function withAttribution(to: RouteLocationRaw): RouteLocationRaw {
        const resolved = router.resolve(to)
        const additions: Partial<Record<keyof Attribution, string>> = {}
        for (const key of attributionKeys) {
          const saved = key === 'channelId' ? routeChannel.value || channel.value : stored[key]
          if (saved && !(key in resolved.query)) additions[key] = saved
        }
        if (!Object.keys(additions).length) return to
        return { ...(typeof to === 'string' ? { path: resolved.path, hash: resolved.hash } : to), query: { ...additions, ...resolved.query } }
      }
      const push = router.push.bind(router)
      const replace = router.replace.bind(router)
      nuxt.hook('app:mounted', () => {
        router.push = to => push(withAttribution(to))
        router.replace = to => replace(withAttribution(to))
      })
      router.afterEach((to, _from, failure) => {
        if (failure) return
        routeChannel.value = entryValue(to.query.channelId)
        if (routeChannel.value && !channel.value) {
          nsfwEnabled.value = entryMode(entryValue(to.query.comics), true, nsfwEnabled.value)
          remember('channelId', routeChannel.value)
        }
      })
    }
    const effectiveChannel = computed(() => routeChannel.value || channel.value || null)
    const hasReferrer = useState('entry-has-referrer', () => import.meta.server
      ? Boolean(useRequestHeaders(['referer']).referer)
      : Boolean(document.referrer))
    function acceptLoginChannel(result: unknown) {
      if (channel.value) return
      const value = currentAttribution().channelId || entryValue(result)
      if (!value) return
      nsfwEnabled.value = entryMode(new URL(window.location.href).searchParams.get('comics'), true, nsfwEnabled.value)
      remember('channelId', value)
    }
    return { provide: {
      comicInitRequests: createRequestCache(1), nsfwEnabled,
      entry: { effectiveChannel, currentAttribution, acceptLoginChannel, showSwitch: computed(() => Boolean(effectiveChannel.value || hasReferrer.value)) },
    } }
  },
})
