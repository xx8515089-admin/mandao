<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { orderHomeModules } from '~/utils/homeLayout'
import type { HomeSource, HomeWeekDay, WeekDay } from '~/types/home'

const { t, locale } = useLocale()
const { revision } = useAccount()
const repo = useComicRepository()
const { data: home, error, refresh, status } = useAsyncData('home-comics', () => repo.home(), { watch: [locale, revision], lazy: true })
const { data: ranking, error: rankError, refresh: refreshRank, status: rankStatus } = useAsyncData('home-ranking', () => repo.rank(), { watch: [locale, revision], lazy: true })
const selectedWeekDay = ref<WeekDay>(1)
const week = shallowRef<HomeWeekDay[]>()
const weekError = shallowRef<unknown>()
const weekPending = ref(true)
let weekRequest = 0
async function refreshWeek() {
  const request = ++weekRequest
  week.value = undefined
  weekError.value = undefined
  weekPending.value = true
  try {
    const data = await repo.week()
    if (request === weekRequest) week.value = data
  }
  catch (error) {
    if (request === weekRequest) weekError.value = error
  }
  finally {
    if (request === weekRequest) weekPending.value = false
  }
}
onMounted(() => {
  selectedWeekDay.value = (new Date().getDay() || 7) as WeekDay
  // All seven days share one response. Selecting a weekday only changes the view.
  watch([locale, revision], refreshWeek, { immediate: true, flush: 'sync' })
})
onBeforeUnmount(() => {
  weekRequest++
})
const homePending = computed(() => status.value === 'pending' || status.value === 'idle')
const rankPending = computed(() => rankStatus.value === 'pending' || rankStatus.value === 'idle')
const modules = computed(() => orderHomeModules(home.value?.modules || []).map(module =>
  module.source === 'rank' ? { ...module, comics: ranking.value || [] } : module,
))
function retryModule(source: HomeSource) {
  if (source === 'rank') return refreshRank()
  if (source === 'week') return refreshWeek()
  return refresh()
}
useSeoMeta({ title: 'Discover · MANDO' })
</script>

<template>
  <div class="page-container home-page">
    <header class="discover-heading">
      <AppBrand /><NuxtLink
        to="/search"
        class="icon-button"
        :aria-label="t('Search comics')"
      ><AppIcon name="Search" /></NuxtLink>
    </header>
    <div class="home-tabs">
      <NuxtLink
        to="/"
        class="active"
      >{{ t('Discover') }}</NuxtLink><NuxtLink to="/featured">{{ t('Featured') }}</NuxtLink>
    </div>
    <ApiState
      :error="error"
      :pending="homePending"
      @retry="refresh()"
    />
    <template v-if="home && !error && !homePending">
      <p
        v-if="home.notice"
        class="account-local-note"
        role="status"
      >
        {{ t(home.notice) }}
      </p>
      <HomeModule
        v-for="module in modules"
        :key="module.id"
        :module="module"
        :week="module.source === 'week' ? week : undefined"
        :week-day="selectedWeekDay"
        :pending="module.source === 'rank' ? rankPending : module.source === 'week' ? weekPending : false"
        :error="module.source === 'rank' ? rankError : module.source === 'week' ? weekError : undefined"
        @retry="retryModule(module.source)"
        @select-week="selectedWeekDay = $event"
      />
      <p
        v-if="!modules.length && !home.community.length"
        class="empty-state"
      >
        {{ t('No comics yet') }}
      </p>
      <section
        v-if="home.community.length"
        class="catalog-section"
      >
        <SectionHeading
          :title="t('You May Like')"
          to="/featured"
        /><div class="comic-grid explore-grid">
          <ComicCard
            v-for="comic in home.community"
            :key="comic.id"
            :comic="comic"
            compact
          />
        </div>
      </section>
    </template>
  </div>
</template>
