import { useComicRepository } from '~/services/comics'

export default defineNuxtPlugin({
  name: 'home-locale-refresh',
  dependsOn: ['comics-init', 'catalog-cache'],
  setup() {
    const { locale } = useLocale()
    const context = useCatalogContext()
    const repo = useComicRepository()
    const { restore, save } = useHomeCache()
    const homeScroll = useState('home-scroll-position', () => 0)
    let request = 0

    // Runs even before the first visit to Home or while Home is deactivated.
    // Start early so the page can join the same fresh request.
    watch(locale, async () => {
      const currentRequest = ++request
      const requestedContext = context.value
      homeScroll.value = 0
      restore(requestedContext)
      try {
        const data = await repo.home(true)
        if (currentRequest !== request || requestedContext !== context.value) return
        save(requestedContext, { home: data })
      }
      catch {
        // Home handles request errors when no snapshot is available.
      }
    }, { flush: 'sync' })
  },
})
