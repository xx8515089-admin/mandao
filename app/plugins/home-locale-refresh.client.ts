import { useComicRepository } from '~/services/comics'
import type { HomeFeed, HomePageSnapshot } from '~/types/home'

export default defineNuxtPlugin({
  name: 'home-locale-refresh',
  dependsOn: ['comics-init', 'catalog-cache'],
  setup() {
    const { locale } = useLocale()
    const context = useCatalogContext()
    const repo = useComicRepository()
    const snapshot = useState<HomePageSnapshot>('home-page-data', () => ({ context: context.value }))
    const homeScroll = useState('home-scroll-position', () => 0)
    const { data: home } = useNuxtData<HomeFeed>('home-comics')
    let request = 0

    // Runs even before the first visit to Home or while Home is deactivated.
    // Invalidate synchronously so page watchers join the same fresh request.
    watch(locale, async () => {
      const currentRequest = ++request
      const requestedContext = context.value
      snapshot.value = { context: requestedContext }
      homeScroll.value = 0
      home.value = undefined
      repo.invalidateHome()
      try {
        const data = await repo.home()
        if (currentRequest !== request || requestedContext !== context.value) return
        snapshot.value = { ...snapshot.value, context: requestedContext, home: data }
        home.value = data
      }
      catch {
        // Leave the new-language cache empty so Home's normal error/retry flow
        // can retry. Never restore the previous language's data on failure.
      }
    }, { flush: 'sync' })
  },
})
