<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { normalizeQuery, queryText } from '~/utils/catalog'

definePageMeta({ alias: '/genres' })
const { t, locale } = useLocale()
const { revision } = useAccount()

const route = useRoute()
const repo = useComicRepository()
const allSortOptions = [
  {
    value: 'popular',
    label: 'Popular',
    description: 'The stories readers keep coming back to',
    icon: 'Flame',
  },
  {
    value: 'rating',
    label: 'Top rated',
    description: 'Reader favorites worth your time',
    icon: 'Star',
  },
  {
    value: 'updated',
    label: 'New updates',
    description: 'Fresh chapters, ready to read',
    icon: 'Clock',
  },
] as const
const sortOptions = computed(() => repo.isMock ? allSortOptions : allSortOptions.slice(0, 1))
const genreRequest = useAsyncData('catalog-genres', () => repo.genres(), { watch: [locale], lazy: true })
const { data: genreData, error: genreError, refresh: refreshGenres, status: genreStatus } = genreRequest
const genreOptions = computed(() => {
  const options = [{ value: 'All', label: 'All' }, ...(genreData.value || []).map(g => ({ value: repo.isMock ? g.genre || '' : String(g.id), label: g.genre || '' }))]
  const id = typeof route.query.genre === 'string' ? route.query.genre : ''
  if (/^[1-9]\d*$/.test(id) && !options.some(g => g.value === id)) options.push({ value: id, label: typeof route.query.genre_name === 'string' ? route.query.genre_name.slice(0, 80) : t('Selected genre') })
  return options
})
const query = computed(() => {
  const value = normalizeQuery(route.query, genreOptions.value.flatMap(g => [g.value, g.label]))
  return repo.isMock ? value : { ...value, sort: 'popular' }
})
const pageSize = 21
// Query identity is independent of labels arriving asynchronously. Different
// filters also need distinct Nuxt keys during overlapping route transitions.
const queryKey = computed(() => JSON.stringify([queryText(route.query.q), queryText(route.query.genre), queryText(route.query.status), queryText(route.query.sort)]))
const listKey = computed(() => `explore-comics:${JSON.stringify([locale.value, revision.value, queryKey.value])}`)
const hasFilters = computed(
  () =>
    query.value.search
    || query.value.genre !== 'All'
    || query.value.status !== 'All'
    || query.value.sort !== 'popular',
)
const search = ref(query.value.search)
const genreRow = shallowRef<HTMLDivElement | null>(null)
let genreObserver: ResizeObserver | undefined
function revealGenre() {
  nextTick(() => {
    const row = genreRow.value
    const selected = row?.querySelector<HTMLButtonElement>('button.active')
    if (row && selected)
      row.scrollTo({
        left: Math.max(0, selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2),
      })
  })
}
onMounted(() => {
  revealGenre()
  if (genreRow.value) {
    genreObserver = new ResizeObserver(revealGenre)
    genreObserver.observe(genreRow.value)
  }
})
onBeforeUnmount(() => genreObserver?.disconnect())
watch(() => query.value.genre, revealGenre)
watch(
  () => query.value.search,
  (value) => {
    search.value = value
  },
)
const {
  data: resultPage,
  status,
  error,
  refresh,
} = useAsyncData(listKey, async () => {
  const key = listKey.value
  const filters = { ...route.query }
  const genre = queryText(filters.genre)
  // Legacy name links need genre IDs; normal numeric filters are independent.
  if (genre && genre !== 'All' && !/^[1-9]\d*$/.test(genre)) await refreshGenres({ dedupe: 'defer' })
  const normalized = normalizeQuery(filters, genreOptions.value.flatMap(g => [g.value, g.label]))
  const criteria = repo.isMock ? normalized : { ...normalized, sort: 'popular' }
  return { key, ...await repo.page(criteria, 1, pageSize) }
}, { lazy: true })
const pending = computed(() => status.value === 'pending' || status.value === 'idle')
const { items: results, total, pending: morePending, error: moreError, hasMore, loadMore } = useInfinitePages(
  () => listKey.value,
  () => resultPage.value,
  page => repo.page({ ...query.value }, page, pageSize),
  pageSize,
)
function filter(key: string, value: string) {
  const next = {
    q: query.value.search,
    genre: query.value.genre,
    status: query.value.status,
    sort: query.value.sort,
    [key]: value.trim(),
  }
  navigateTo({
    path: '/explore',
    query: {
      q: next.q || undefined,
      genre: next.genre === 'All' ? undefined : next.genre,
      genre_name: genreOptions.value.find(g => g.value === next.genre)?.label,
      status: next.status === 'All' ? undefined : next.status,
      sort: next.sort === 'popular' ? undefined : next.sort,
    },
  })
}
function clearSearch() {
  search.value = ''
  filter('q', '')
}
useSeoMeta({ title: 'Browse · MANDO' })
</script>

<template>
  <div class="page-container inner-page explore-page">
    <div class="page-intro">
      <h1>
        {{ t('Genres') }}
      </h1>
      <p>{{ t('Fantasy, romance, mystery, and everything in between.') }}</p>
    </div>
    <form
      class="explore-search"
      role="search"
      @submit.prevent="filter('q', search)"
    >
      <AppIcon name="Search" /><input
        v-model="search"
        enterkeyhint="search"
        :placeholder="t('Search comic titles')"
        :aria-label="t('Search comic titles')"
      ><button
        v-if="search"
        type="button"
        class="icon-button"
        :aria-label="t('Clear search')"
        @click="clearSearch"
      >
        <AppIcon
          name="X"
          :size="17"
        />
      </button><button
        class="button primary"
        :aria-label="t('Search comics')"
      >
        <span class="full-copy">{{ t('Search comics') }}</span><span
          class="short-copy"
          aria-hidden="true"
        >{{ t('Search') }}</span>
      </button>
    </form>
    <ApiState
      :error="genreError"
      :pending="genreStatus === 'pending' || genreStatus === 'idle'"
      @retry="refreshGenres()"
    />
    <div class="filter-panel">
      <div
        ref="genreRow"
        class="filter-row genre-filter"
        role="group"
        :aria-label="t('Filter by genre')"
      >
        <span>{{ t('Genre') }}</span><button
          v-for="genre in genreOptions"
          :key="genre.value"
          :class="{ active: query.genre === genre.value || query.genre === genre.label }"
          :aria-pressed="query.genre === genre.value || query.genre === genre.label"
          @click="filter('genre', genre.value)"
        >
          {{ t(genre.label) }}
        </button>
      </div>
      <div
        class="filter-row status-filter"
        role="group"
        :aria-label="t('Filter by status')"
      >
        <span>{{ t('Status') }}</span><button
          v-for="item in ['All', 'Ongoing', 'Completed']"
          :key="item"
          :class="{ active: query.status === item }"
          :aria-pressed="query.status === item"
          @click="filter('status', item)"
        >
          {{ t(item) }}
        </button>
      </div>
    </div>
    <div class="results-heading">
      <span
        v-if="pending"
        role="status"
      >{{ t('Finding comics…') }}</span>
      <span v-else-if="error">{{ t('Results unavailable') }}</span>
      <span
        v-else
        aria-live="polite"
      >{{ t('Discover') }} <strong>{{ t(total) }}</strong> {{ t('comics')
      }}<span v-if="query.search"> · “{{ t(query.search) }}”</span></span><NuxtLink
        v-if="hasFilters"
        to="/explore"
        class="text-link reset-filters"
        :aria-label="t('Reset filters')"
      ><AppIcon
        name="RotateCcw"
        :size="14"
      /><span class="full-copy">{{
        t('Reset filters')
      }}</span><span
        class="short-copy"
        aria-hidden="true"
      >{{ t('Reset') }}</span></NuxtLink>
      <div class="sort-control">
        <span>{{ t('Sort') }}</span><AppSelect
          :model-value="query.sort"
          :options="sortOptions"
          :label="t('Sort comics')"
          :menu-label="t('Sort by')"
          icon="SlidersHorizontal"
          @update:model-value="filter('sort', $event)"
        />
      </div>
    </div>
    <div
      v-if="pending"
      class="empty-state"
      role="status"
    >
      {{ t('Finding your next read…') }}
    </div>
    <div
      v-else-if="error"
      class="empty-state"
    >
      <AppIcon
        name="RotateCcw"
        :size="40"
      />
      <h2>{{ t('Unable to load comics') }}</h2>
      <p>{{ error.message }}</p>
      <button
        class="button primary"
        @click="refresh()"
      >
        {{ t('Try again') }}
      </button>
    </div>
    <div
      v-else-if="!results?.length"
      class="empty-state"
    >
      <AppIcon
        name="Search"
        :size="40"
      />
      <h2>{{ t('No comics found') }}</h2>
      <p>{{ t('Try another keyword or genre.') }}</p>
      <NuxtLink
        to="/explore"
        class="button primary"
      >{{ t('Browse all comics') }}</NuxtLink>
    </div>
    <div
      v-else
      class="comic-grid explore-grid"
    >
      <ComicCard
        v-for="comic in results"
        :key="comic.id"
        :comic="comic"
      />
    </div>
    <InfiniteLoadTrigger
      v-if="!pending && !error && results.length"
      :pending="morePending"
      :error="moreError"
      :has-more="hasMore"
      @load="loadMore"
    />
  </div>
</template>
