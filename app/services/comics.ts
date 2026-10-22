import { comics, genres as demoGenres } from '~/data/comics'
import { filterComics } from '~/utils/catalog'
import { mapComic, mapDetail, mapChapter, mapComicPage } from '~/utils/backendMapping'
import { apiCode } from '~/utils/api'
import { mapHomeGroups, mapHomeWeek, resolveHomeLayout, resolveHomeSource, WEEK_DAYS } from '~/utils/homeLayout'
import type { Comic, ComicQuery, Chapter } from '~/types/comic'
import type { HomeFeed, HomeWeekDay } from '~/types/home'
import type { Comic as ApiComic, ComicDetail, ComicPage, ChapterDetail, Home, Genre } from '~/types/backend'

export function useComicRepository() {
  const config = useRuntimeConfig()
  const mock = String(config.public.useMock) === 'true'
  const api = useApi()
  const { locale } = useLocale()
  const revision = useState('account-revision', () => 0)
  const catalogContext = useCatalogContext()
  const initialization = useState<{ context: string, data: Home } | null>('comics-initialization', () => null)
  const initRequests = useNuxtApp().$comicInitRequests
  const initGeneration = useState('comics-initialization-generation', () => 0)
  const initContext = () => catalogContext.value
  const cache = import.meta.client ? useNuxtApp().$catalogCache : undefined
  const cacheKey = (resource: string, args: unknown) => JSON.stringify([config.public.apiBase, mock, locale.value, resource === 'home' ? 'catalog' : revision.value, resource, args])
  function cached<T>(resource: string, args: unknown, load: () => Promise<T>, ttl = 60000) {
    const key = cacheKey(resource, args)
    return cache ? cache.read(key, load, ttl) : load()
  }
  async function initialize(): Promise<Home> {
    const context = initContext()
    const generation = initGeneration.value
    if (initialization.value?.context === context) return initialization.value.data
    return initRequests.read(context, async () => {
      const data = (await api<Home>('/api/comics/init', { method: 'GET', query: { isWeb: 1 } })).data || {}
      if (initContext() === context && initGeneration.value === generation) initialization.value = { context, data }
      return data
    }, 0)
  }
  async function genres(): Promise<Genre[]> {
    return mock ? demoGenres.filter(g => g !== 'All').map((genre, id) => ({ id: id + 1, genre })) : (await initialize()).genre || []
  }
  async function page(query: ComicQuery = {}, page = 1, pageSize = 21) {
    if (mock) {
      const list = filterComics(comics, query)
      return { list: list.slice((page - 1) * pageSize, page * pageSize), total: list.length }
    }
    const genre = query.genre && /^\d+$/.test(query.genre)
      ? { id: Number(query.genre) }
      : query.genre && query.genre !== 'All'
        ? (await genres()).find(item => String(item.id) === query.genre || item.genre === query.genre)
        : undefined
    const params = {
      searchTitle: query.search || undefined, searchGenre: genre?.id,
      searchState: query.status === 'Completed' ? 1 : query.status === 'Ongoing' ? 0 : undefined,
      page, pageSize,
    }
    return cached('page', params, async () => {
      return mapComicPage(await api<ComicPage>('/api/comics/list', { query: params }))
    })
  }
  async function get(id: string): Promise<Comic> {
    if (!mock) return mapDetail((await api<ComicDetail>('/api/comics/details', { query: { comicsId: id } })).data)
    const comic = comics.find(comic => comic.id === id)
    if (!comic) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
    return { ...comic, chapterList: Array.from({ length: comic.chapters }, (_, i) => ({ id: String(i + 1), number: i + 1, title: `Chapter ${i + 1}`, readable: true, coins: 0 })) }
  }
  async function chapterById(id: string, position: number): Promise<Chapter> {
    if (mock) return { number: position, title: 'A New Beginning', pages: [], demo: true }
    return mapChapter((await api<ChapterDetail>('/api/comics/chapter/details', { query: { chapterId: id } })).data, position)
  }
  return {
    isMock: mock, genres, page, get, chapterById,
    invalidateHome() {
      initGeneration.value++
      initialization.value = null
      initRequests.invalidate(initContext())
      cache?.invalidate(cacheKey('home', null))
    },
    async list(query: ComicQuery = {}): Promise<Comic[]> {
      return (await page(query)).list
    },
    home(): Promise<HomeFeed> {
      return cached<HomeFeed>('home', null, async () => {
        if (mock) return {
          groups: [{ id: 'demo', title: 'Discover', modules: [
            { style: 1, title: '', comics: comics.slice(0, 3) },
            { style: 1, title: 'Staff Picks', comics },
            { style: 2, title: 'You May Like', comics: comics.slice(0, 6) },
            { style: 3, title: 'Top Ranking', comics: [] },
            { style: 4, title: 'Discover', comics: comics.slice(0, 3) },
            { style: 5, title: 'Featured', comics },
            { style: 6, title: 'Weekly recommendations', comics: [] },
          ].map((module, index) => ({ ...module, id: `demo-${index}`, groupTitle: '', canSeeAll: module.style !== 6, layout: resolveHomeLayout(module.style, module.title), source: resolveHomeSource(module.style) })) }],
          community: [], notice: '',
        }
        // Start fallback content alongside initialization, and handle early errors
        // even when successful initialization means this result is not needed.
        const catalog = page().then(data => ({ data }), (error: unknown) => ({ error }))
        let data: Home
        try {
          data = await initialize()
        }
        catch (error) {
          if (apiCode(error) === -401 || apiCode(error) === -404) throw error
          const fallback = await catalog
          if ('error' in fallback) throw fallback.error
          return {
            groups: [{ id: 'fallback', title: 'Discover', modules: [
              { id: 'catalog', title: 'Discover', groupTitle: '', canSeeAll: false, style: null, layout: 'rail', source: 'init', comics: fallback.data.list },
              { id: 'fallback-rank', title: 'Top Ranking', groupTitle: '', canSeeAll: false, style: 3, layout: 'ranked', source: 'rank', comics: [] },
              { id: 'fallback-week', title: 'Weekly recommendations', groupTitle: '', canSeeAll: false, style: 6, layout: 'weekly', source: 'week', comics: [] },
            ] }],
            community: [], notice: 'Some recommendations are temporarily unavailable.',
          }
        }
        return {
          notice: '',
          groups: mapHomeGroups(data?.init),
          community: (data?.community || []).map(item => mapComic({ ...item, id: item.comics_id ?? item.id, genres: item.genre, chapters: undefined })),
        }
      })
    },
    async rank(search?: string) {
      return mock
        ? filterComics(comics).slice(0, 9)
        : cached('rank', search || '', async () => ((await api<ApiComic[]>('/api/comics/rank', { query: { comicsName: search } })).data || []).map(mapComic))
    },
    async week(): Promise<HomeWeekDay[]> {
      if (mock) return WEEK_DAYS.map(value => ({ day: value, comics: value === 7 ? [] : comics.slice(value - 1, value + 3) }))
      return cached('week', 'all', async () => {
        const data = (await api<Record<string, ApiComic[]>>('/api/comics/week')).data
        return mapHomeWeek(data)
      })
    },
    async similar(id: string) {
      return mock
        ? comics.filter(c => c.id !== id).slice(0, 6)
        : ((await api<ApiComic[]>('/api/comics/similar', { query: { comicsId: id,
          } })).data || []).map(mapComic)
    },
    async chapter(id: string, position: number, detail?: Comic): Promise<Chapter> {
      if (mock) return { number: position, title: 'A New Beginning', pages: [], demo: true }
      const entry = (detail || await get(id)).chapterList?.[position - 1]
      if (!entry) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
      return chapterById(entry.id, position)
    },
    async collection(page = 1) {
      return mapComicPage(await api<ComicPage>('/api/comics/collect/list', { query: { page, pageSize: 21 } }))
    },
  }
}
