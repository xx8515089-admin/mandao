import { useComicRepository } from '~/services/comics'
import type { HomeFeed } from '~/types/home'
import type { Comic } from '~/types/comic'

// These promises belong to one SSR request, never a shared server cache.
// Start catalogue requests before app.vue waits for the user's profile.
export default defineNuxtPlugin({
  name: 'home-bootstrap',
  dependsOn: ['comics-init'],
  setup(nuxtApp) {
    const { warmed } = useHomeCache()
    const requests: { home?: Promise<HomeFeed>, ranking?: Promise<Comic[]> } = {}
    nuxtApp.hook('app:created', () => {
      if (useRoute().path !== '/' || warmed.value) return
      const repo = useComicRepository()
      requests.home = repo.home()
      requests.ranking = repo.rank()
      // The homepage consumes the original promises and renders retry states.
      // Handle early rejections while account initialization is still pending.
      void requests.home.catch(() => {})
      void requests.ranking.catch(() => {})
    })
    return { provide: { initialHomeRequests: requests } }
  },
})
