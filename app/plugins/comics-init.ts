import { createRequestCache } from '~/utils/requestCache'

// Per Nuxt app (per SSR request): only coalesce concurrent initialization calls.
export default defineNuxtPlugin({
  name: 'comics-init',
  setup: () => ({ provide: { comicInitRequests: createRequestCache(1) } }),
})
