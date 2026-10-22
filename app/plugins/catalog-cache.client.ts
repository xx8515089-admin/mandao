import { createRequestCache } from '~/utils/requestCache'

export default defineNuxtPlugin({
  name: 'catalog-cache',
  setup: () => ({ provide: { catalogCache: createRequestCache() } }),
})
