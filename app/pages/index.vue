<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { orderHomeModules, selectHomeGroup } from '~/utils/homeLayout'
import type { HomeSource, WeekDay } from '~/types/home'

defineOptions({ name: 'HomePage' })
definePageMeta({ key: 'home', keepalive: true, scrollToTop: false })

const { t } = useLocale()
const { $nsfwEnabled: nsfwEnabled } = useNuxtApp()
const { showSwitch } = useNuxtApp().$entry
const ageDialog = ref<HTMLDialogElement>()
const ageConfirmed = useState('age-confirmed', () => false)
const ageConfirmationKey = 'mando-age-confirmed'
function restoreAgeConfirmation() {
  if (ageConfirmed.value) return
  try {
    ageConfirmed.value = localStorage.getItem(ageConfirmationKey) === 'yes'
  }
  catch { /* Keep the in-memory choice if browser storage is unavailable. */ }
}
onMounted(() => {
  restoreAgeConfirmation()
  if (!ageConfirmed.value) {
    const artwork = new Image()
    artwork.fetchPriority = 'low'
    artwork.src = '/illustrations/age-confirmation.webp'
    void artwork.decode().catch(() => {})
  }
})
const route = useRoute()
const router = useRouter()
function selectContentMode(enabled: boolean) {
  nsfwEnabled.value = enabled
  // An explicit entry mode is read again on a full reload or a restored tab.
  if (route.query.comics === '0' || route.query.comics === '1') {
    void router.replace({ path: route.path, hash: route.hash, query: { ...route.query, comics: enabled ? '1' : '0' } })
  }
}
function requestContentMode() {
  if (nsfwEnabled.value) {
    selectContentMode(false)
    return
  }
  restoreAgeConfirmation()
  if (ageConfirmed.value) selectContentMode(true)
  else ageDialog.value?.showModal()
}
function confirmAge() {
  ageDialog.value?.close()
  ageConfirmed.value = true
  try {
    localStorage.setItem(ageConfirmationKey, 'yes')
  }
  catch { /* The confirmation still applies on this page. */ }
  selectContentMode(true)
}
const selectedTab = useHomeTab()
const pendingTab = ref<string>()
const categorySwitched = ref(false)
let tabFrame = 0
function cancelTabSwitch() {
  if (tabFrame) cancelAnimationFrame(tabFrame)
  tabFrame = 0
  pendingTab.value = undefined
}
// Accept existing bookmarks once; new tab selections only update page state.
if (typeof route.query.tab === 'string') selectedTab.value = route.query.tab
const repo = useComicRepository()
const initialRequests = import.meta.server ? useNuxtApp().$initialHomeRequests : undefined
const { remember: rememberCollection } = useHomeCollection()
const context = useCatalogContext()
const { warmed, snapshots, restore, save } = useHomeCache()
const deferServer = warmed.value
const homeScroll = useState('home-scroll-position', () => 0)
const selectedWeekDay = useState<WeekDay>('home-selected-weekday', () => 1)
watch(context, () => {
  cancelTabSwitch()
  categorySwitched.value = false
  restore(context.value)
  homeScroll.value = 0
})
onMounted(() => {
  restore(context.value)
  const snapshot = snapshots.value[context.value]
  if (snapshot?.home && !deferServer) save(context.value, snapshot)
})
function cached<K extends 'home' | 'ranking' | 'week'>(key: K) {
  return snapshots.value[context.value]?.[key]
}
async function loadHome() {
  const requestedContext = context.value
  const value = await (initialRequests?.home || repo.home(import.meta.client))
  if (requestedContext === context.value) save(requestedContext, { home: value })
  return value
}
async function loadRanking() {
  const requestedContext = context.value
  const value = await (initialRequests?.ranking || repo.rank(undefined, import.meta.client))
  if (requestedContext === context.value) save(requestedContext, { ranking: value })
  return value
}
const { error, refresh, status } = useAsyncData('home-comics', loadHome, {
  watch: [context], lazy: true, server: !deferServer,
  getCachedData: (_key, nuxt) => nuxt.isHydrating && !deferServer ? cached('home') : undefined,
})
const { error: rankError, refresh: refreshRank, status: rankStatus } = useAsyncData('home-ranking', loadRanking, {
  watch: [context], lazy: true, server: !deferServer,
  getCachedData: (_key, nuxt) => nuxt.isHydrating && !deferServer ? cached('ranking') : undefined,
})
const weekError = shallowRef<unknown>()
const weekPending = ref(true)
let weekRequest = 0
async function refreshWeek() {
  if (!needsWeek.value) return
  const request = ++weekRequest
  const requestedContext = context.value
  weekError.value = undefined
  weekPending.value = true
  try {
    const data = await repo.week(true)
    if (request === weekRequest && requestedContext === context.value) {
      save(requestedContext, { week: data })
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
  selectedWeekDay.value = (new Date().getDay() || 7) as WeekDay
  // Load the shared seven-day response only when the active category uses it.
  watch([context, needsWeek], refreshWeek, { immediate: true })
})
let scrollFrame = 0
let active = false
let visited = false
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
  if (visited) {
    void refresh()
    void refreshRank()
    void refreshWeek()
  }
  visited = true
  void nextTick(restoreScroll)
})
onDeactivated(() => {
  ageDialog.value?.close()
  active = false
  cancelAnimationFrame(scrollFrame)
  cancelTabSwitch()
})
onBeforeUnmount(() => {
  stopPageHook()
  cancelAnimationFrame(scrollFrame)
  cancelTabSwitch()
  weekRequest++
})
const homePending = computed(() => status.value === 'pending' || status.value === 'idle')
const rankPending = computed(() => rankStatus.value === 'pending' || rankStatus.value === 'idle')
const displayedHome = computed(() => cached('home'))
const displayedRanking = computed(() => cached('ranking'))
const displayedWeek = computed(() => cached('week'))
const activeGroup = computed(() => selectHomeGroup(displayedHome.value?.groups || [], selectedTab.value))
const needsWeek = computed(() => activeGroup.value?.modules.some(module => module.source === 'week') === true)
function selectTab(id: string) {
  if (pendingTab.value === id) return
  cancelTabSwitch()
  if (id === activeGroup.value?.id) {
    window.scrollTo({ top: 0, behavior: 'instant' })
    return
  }
  pendingTab.value = id
  // Paint the selected tab before mounting the next category.
  tabFrame = requestAnimationFrame(() => {
    tabFrame = requestAnimationFrame(() => {
      tabFrame = 0
      pendingTab.value = undefined
      if (!displayedHome.value?.groups.some(group => group.id === id)) return
      homeScroll.value = 0
      window.scrollTo({ top: 0, behavior: 'instant' })
      categorySwitched.value = true
      selectedTab.value = id
    })
  })
}
const community = computed(() => activeGroup.value?.id === displayedHome.value?.groups[0]?.id ? displayedHome.value?.community || [] : [])
const modules = computed(() => orderHomeModules(activeGroup.value?.modules || []).map(module =>
  module.source === 'rank' ? { ...module, comics: displayedRanking.value || [] } : module,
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
useSeoMeta({ title: 'Discover' })
</script>

<template>
  <div class="page-container home-page">
    <dialog
      ref="ageDialog"
      class="age-dialog"
      aria-labelledby="age-question"
      aria-describedby="age-explanation"
      @click.self="ageDialog?.close()"
    >
      <div class="age-dialog-card">
        <p class="age-dialog-title">
          {{ t('Age Verification') }}
        </p>
        <h2 id="age-question">
          {{ t('Are you over 18 years old?') }}
        </h2>
        <p id="age-explanation">
          {{ t('You need to confirm that you are over 18 years old to read adult content.') }}
        </p>
        <div class="age-dialog-actions">
          <button
            type="button"
            @click="ageDialog?.close()"
          >
            {{ t('No') }}
          </button>
          <button
            type="button"
            @click="confirmAge"
          >
            {{ t('Yes') }}
          </button>
        </div>
      </div>
    </dialog>
    <div>
      <header class="home-header">
        <div class="discover-heading">
          <AppBrand home-logo />
          <button
            v-if="showSwitch"
            type="button"
            role="switch"
            class="nsfw-switch"
            :aria-checked="nsfwEnabled === true"
            :aria-haspopup="nsfwEnabled || ageConfirmed ? undefined : 'dialog'"
            @click="requestContentMode"
          >
            <span class="nsfw-track">
              <span
                class="nsfw-thumb"
                aria-hidden="true"
              />
              <span class="nsfw-label">NSFW</span>
            </span>
          </button>
          <NuxtLink
            to="/search"
            class="icon-button"
            :aria-label="t('Search comics')"
          ><AppIcon name="Search" /></NuxtLink>
        </div>
      </header>
      <HomeTabs
        :groups="displayedHome?.groups || []"
        :selected-id="pendingTab ?? activeGroup?.id"
        @select="selectTab"
      />
      <div :aria-busy="homePending && !displayedHome">
        <ApiState
          :error="homePending || displayedHome ? undefined : error"
          :pending="homePending && !displayedHome"
          @retry="refresh()"
        />
        <template v-if="displayedHome">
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
            <HomeViewportSection
              :class="{ 'home-category-enter': categorySwitched && index === 0 }"
              :defer-initial="categorySwitched && index > 0"
            >
              <HomeModule
                :module="module"
                :priority="index === 0"
                :group-id="activeGroup?.id"
                :week="module.source === 'week' ? displayedWeek : undefined"
                :week-day="selectedWeekDay"
                :pending="module.source === 'rank' ? rankPending && !displayedRanking : module.source === 'week' ? weekPending && !displayedWeek : false"
                :error="module.source === 'rank' && !displayedRanking ? rankError : module.source === 'week' && !displayedWeek ? weekError : undefined"
                @retry="retryModule(module.source)"
                @select-week="selectedWeekDay = $event"
              />
            </HomeViewportSection>
            <ClientOnly v-if="index === continueAfter">
              <HomeContinueReading :known-comics="knownReadingComics" />
            </ClientOnly>
          </template>
          <p
            v-if="!modules.length && !community.length"
            :key="activeGroup?.id"
            class="empty-state"
            :class="{ 'home-category-enter': categorySwitched }"
          >
            {{ t('No comics yet') }}
          </p>
          <HomeViewportSection
            v-if="community.length"
            :class="{ 'home-category-enter': categorySwitched && !modules.length }"
            :defer-initial="categorySwitched && modules.length > 0"
          >
            <section
              class="catalog-section"
            >
              <SectionHeading
                :title="t('You May Like')"
                to="/more/community"
                @navigate="rememberCollection({ id: 'community', title: t('You May Like'), groupId: activeGroup?.id, source: 'init', comics: community })"
              /><div class="comic-grid explore-grid">
                <ComicCard
                  v-for="(comic, index) in community"
                  :key="index"
                  :comic="comic"
                  compact
                />
              </div>
            </section>
          </HomeViewportSection>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .home-category-enter { animation: home-category-enter 160ms ease-out; }
  @keyframes home-category-enter {
    from { opacity: 0.72; transform: translateY(4px); }
  }
}
</style>
