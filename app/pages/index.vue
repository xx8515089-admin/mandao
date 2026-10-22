<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { orderHomeModules, selectHomeGroup } from '~/utils/homeLayout'
import type { HomeFeed, HomePageSnapshot, HomeSource, HomeWeekDay, WeekDay } from '~/types/home'
import type { Comic } from '~/types/comic'

defineOptions({ name: 'HomePage' })
definePageMeta({ key: 'home', keepalive: true, scrollToTop: false })

const { t, locale } = useLocale()
const route = useRoute()
const selectedTab = useHomeTab()
// Accept existing bookmarks once; new tab selections only update page state.
if (typeof route.query.tab === 'string') selectedTab.value = route.query.tab
const repo = useComicRepository()
const initialRequests = import.meta.server ? useNuxtApp().$initialHomeRequests : undefined
const { remember: rememberCollection } = useHomeCollection()
const context = useCatalogContext()
const snapshot = useState<HomePageSnapshot>('home-page-data', () => ({ context: context.value }))
const homeScroll = useState('home-scroll-position', () => 0)
const selectedWeekDay = useState<WeekDay>('home-selected-weekday', () => 1)
if (snapshot.value.context !== context.value) snapshot.value = { context: context.value }
watch(context, () => {
  snapshot.value = { context: context.value }
  homeScroll.value = 0
}, { flush: 'sync' })
function cached<K extends 'home' | 'ranking' | 'week'>(key: K) {
  return snapshot.value.context === context.value ? snapshot.value[key] : undefined
}
async function loadHome() {
  const requestedContext = context.value
  const value = await (initialRequests?.home || repo.home())
  if (requestedContext === context.value) snapshot.value = { ...snapshot.value, context: requestedContext, home: value }
  return value
}
async function loadRanking() {
  const requestedContext = context.value
  const value = await (initialRequests?.ranking || repo.rank())
  if (requestedContext === context.value) snapshot.value = { ...snapshot.value, context: requestedContext, ranking: value }
  return value
}
const { data: home, error, refresh, status } = useAsyncData('home-comics', loadHome, {
  watch: [locale], lazy: true,
  getCachedData: (_key, _nuxt, request) => request.cause === 'initial' ? cached('home') : undefined,
})
const { data: ranking, error: rankError, refresh: refreshRank, status: rankStatus } = useAsyncData('home-ranking', loadRanking, {
  watch: [locale], lazy: true,
  getCachedData: (_key, _nuxt, request) => request.cause === 'initial' ? cached('ranking') : undefined,
})
const week = shallowRef<HomeWeekDay[]>()
const weekError = shallowRef<unknown>()
const weekPending = ref(true)
let weekRequest = 0
async function refreshWeek() {
  const request = ++weekRequest
  const requestedContext = context.value
  week.value = undefined
  weekError.value = undefined
  weekPending.value = true
  try {
    const data = await repo.week()
    if (request === weekRequest && requestedContext === context.value) {
      week.value = data
      snapshot.value = { ...snapshot.value, context: requestedContext, week: data }
    }
  }
  catch (error) {
    if (request === weekRequest) weekError.value = error
  }
  finally {
    if (request === weekRequest) weekPending.value = false
  }
}
onMounted(() => {
  if ('tab' in route.query) {
    const query = { ...route.query }
    delete query.tab
    void navigateTo({ path: '/', query, hash: route.hash }, { replace: true })
  }
  const savedWeek = cached('week')
  if (savedWeek) {
    week.value = savedWeek
    weekPending.value = false
  }
  else {
    selectedWeekDay.value = (new Date().getDay() || 7) as WeekDay
    void refreshWeek()
  }
  // All seven days share one response. Selecting a weekday only changes the view.
  watch(locale, refreshWeek)
})
let scrollFrame = 0
let active = false
function restoreScroll() {
  if (!active || route.path !== '/') return
  cancelAnimationFrame(scrollFrame)
  scrollFrame = requestAnimationFrame(() => window.scrollTo({ top: homeScroll.value, behavior: 'instant' }))
}
// Restore after Nuxt has finished inserting the activated page.
const stopPageHook = useNuxtApp().hook('page:loading:end', restoreScroll)
onBeforeRouteLeave(() => {
  homeScroll.value = window.scrollY
})
onActivated(() => {
  active = true
  void nextTick(restoreScroll)
})
onDeactivated(() => {
  active = false
  cancelAnimationFrame(scrollFrame)
})
onBeforeUnmount(() => {
  stopPageHook()
  cancelAnimationFrame(scrollFrame)
  weekRequest++
})
const homePending = computed(() => status.value === 'pending' || status.value === 'idle')
const rankPending = computed(() => rankStatus.value === 'pending' || rankStatus.value === 'idle')
// Keep a display-only copy while refreshing. Language caches above are
// still invalidated immediately; these old cards are inert beneath the mask.
const previousHome = shallowRef<HomeFeed>()
const previousRanking = shallowRef<Comic[]>()
const previousWeek = shallowRef<HomeWeekDay[]>()
watch(home, (value) => {
  if (value) previousHome.value = value
}, { immediate: true, flush: 'sync' })
watch(ranking, (value) => {
  if (value) previousRanking.value = value
}, { immediate: true, flush: 'sync' })
watch(week, (value) => {
  if (value) previousWeek.value = value
}, { immediate: true, flush: 'sync' })
const displayedHome = computed(() => home.value || (homePending.value ? previousHome.value : undefined))
const displayedRanking = computed(() => ranking.value || (rankPending.value ? previousRanking.value : undefined))
const displayedWeek = computed(() => week.value || (weekPending.value ? previousWeek.value : undefined))
const activeGroup = computed(() => selectHomeGroup(displayedHome.value?.groups || [], selectedTab.value))
const community = computed(() => activeGroup.value?.id === displayedHome.value?.groups[0]?.id ? displayedHome.value?.community || [] : [])
const modules = computed(() => orderHomeModules(activeGroup.value?.modules || []).map(module =>
  module.source === 'rank' ? { ...module, comics: displayedRanking.value || [] } : module,
))
const pageRefreshing = computed(() => Boolean(displayedHome.value) && (
  homePending.value
  || (rankPending.value && previousRanking.value !== undefined && modules.value.some(module => module.source === 'rank'))
  || (weekPending.value && previousWeek.value !== undefined && modules.value.some(module => module.source === 'week'))
))
const continueAfter = computed(() => modules.value.findIndex(module => module.layout === 'hero'))
const knownReadingComics = computed(() => [
  ...(displayedHome.value?.groups.flatMap(group => group.modules.flatMap(module => module.comics)) || []),
  ...(displayedHome.value?.community || []), ...(displayedRanking.value || []),
])
function retryModule(source: HomeSource) {
  if (source === 'rank') return refreshRank()
  if (source === 'week') return refreshWeek()
  return refresh()
}
useSeoMeta({ title: 'Discover · MANDO' })
</script>

<template>
  <div class="page-container home-page">
    <div
      :inert="pageRefreshing"
      :aria-busy="pageRefreshing"
    >
      <header class="home-header">
        <div class="discover-heading">
          <AppBrand /><NuxtLink
            to="/search"
            class="icon-button"
            :aria-label="t('Search comics')"
          ><AppIcon name="Search" /></NuxtLink>
        </div>
        <HomeTabs
          :groups="displayedHome?.groups || []"
          :selected-id="activeGroup?.id"
        />
      </header>
      <ApiState
        :error="homePending ? undefined : error"
        :pending="homePending && !displayedHome"
        @retry="refresh()"
      />
      <template v-if="displayedHome && (!error || homePending)">
        <p
          v-if="displayedHome.notice"
          class="account-local-note"
          role="status"
        >
          {{ t(displayedHome.notice) }}
        </p>
        <ClientOnly v-if="continueAfter === -1">
          <HomeContinueReading :known-comics="knownReadingComics" />
        </ClientOnly>
        <template
          v-for="(module, index) in modules"
          :key="module.id"
        >
          <HomeModule
            :module="module"
            :group-id="activeGroup?.id"
            :week="module.source === 'week' ? displayedWeek : undefined"
            :week-day="selectedWeekDay"
            :pending="module.source === 'rank' ? rankPending && !(pageRefreshing && displayedRanking) : module.source === 'week' ? weekPending && !(pageRefreshing && displayedWeek) : false"
            :error="pageRefreshing ? undefined : module.source === 'rank' ? rankError : module.source === 'week' ? weekError : undefined"
            @retry="retryModule(module.source)"
            @select-week="selectedWeekDay = $event"
          />
          <ClientOnly v-if="index === continueAfter">
            <HomeContinueReading :known-comics="knownReadingComics" />
          </ClientOnly>
        </template>
        <p
          v-if="!modules.length && !community.length"
          class="empty-state"
        >
          {{ t('No comics yet') }}
        </p>
        <section
          v-if="community.length"
          class="catalog-section"
        >
          <SectionHeading
            :title="t('You May Like')"
            to="/more/community"
            @navigate="rememberCollection({ id: 'community', title: t('You May Like'), groupId: activeGroup?.id, source: 'init', comics: community })"
          /><div class="comic-grid explore-grid">
            <ComicCard
              v-for="comic in community"
              :key="comic.id"
              :comic="comic"
              compact
            />
          </div>
        </section>
      </template>
    </div>
    <ApiState
      :pending="pageRefreshing"
      overlay
    />
  </div>
</template>
