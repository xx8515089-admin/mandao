import { createRequestCache } from '~/utils/requestCache'

export default defineNuxtPlugin(() => ({
  provide: { catalogCache: createRequestCache() },
}))
