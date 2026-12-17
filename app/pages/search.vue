<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { queryText } from '~/utils/catalog'

const { t } = useLocale()
const catalogContext = useCatalogContext()
const { revision } = useAccount()
const route = useRoute()
const router = useRouter()
const repo = useComicRepository()
const { data: genreData, status: genreStatus, error: genreError, refresh: refreshGenres } = useAsyncData('search-genres', () => repo.genres(), { watch: [catalogContext, revision], lazy: true })
// URL parameters are entry values; filtering stays within this page.
const criteria = ref({
  term: queryText(route.query.q).slice(0, 100),
  genre: queryText(route.query.genre),
  page: 1,
})
const term = computed(() => criteria.value.term)
const selectedGenre = computed(() => criteria.value.genre)
const page = computed({
  get: () => criteria.value.page,
  set: (value) => { criteria.value = { ...criteria.value, page: value } },
})
const hasFilters = computed(() => !!term.value || !!selectedGenre.value)
const selectedGenreName = computed(() => genreData.value?.find(genre =>
  (repo.isMock ? genre.genre : String(genre.id)) === selectedGenre.value,
)?.genre || selectedGenre.value)
const search = ref(term.value)
const recent = ref<string[]>([])
const searchKey = 'mando-search-history-v1'
const storageFailed = ref(false)
function goBack(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && previous.startsWith('/') && !previous.startsWith('//')) {
    router.back()
  }
  else void router.replace('/')
}
function persist() {
  try {
    localStorage.setItem(searchKey, JSON.stringify(recent.value))
    storageFailed.value = false
  }
  catch {
    storageFailed.value = true
  }
}
function remember(value: string) {
  if (!value) return
  recent.value = [value, ...recent.value.filter(item => item !== value)].slice(0, 8)
  persist()
}
onMounted(() => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(searchKey) || '[]')
    if (Array.isArray(saved))
      recent.value = [
        ...new Set(
          saved
            .filter((item): item is string => typeof item === 'string' && !!item.trim())
            .map(item => item.trim().slice(0, 100)),
        ),
      ].slice(0, 8)
  }
  catch {
    storageFailed.value = true
  }
  remember(term.value)
})
watch(term, (value) => {
  search.value = value
  remember(value)
})
function submit(value = search.value) {
  criteria.value = { ...criteria.value, term: value.trim().slice(0, 100), page: 1 }
}
function selectGenre(value: string) {
  criteria.value = { ...criteria.value, genre: selectedGenre.value === value ? '' : value, page: 1 }
}
function clearFilters() {
  search.value = ''
  criteria.value = { term: '', genre: '', page: 1 }
}
function clearHistory() {
  recent.value = []
  persist()
}
const {
  data: resultPage,
  status,
  error,
  refresh,
} = useAsyncData(
  'search-results',
  () =>
    hasFilters.value ? repo.page({ search: term.value, genre: selectedGenre.value }, page.value) : Promise.resolve({ list: [], total: 0 }),
  { watch: [criteria, catalogContext, revision], lazy: true },
)
const results = computed(() => resultPage.value?.list || [])
const { data: popular, error: popularError, status: popularStatus, refresh: refreshPopular } = useAsyncData('search-popular', () =>
  hasFilters.value ? Promise.resolve([]) : repo.rank(), { watch: [hasFilters, catalogContext, revision], lazy: true },
)
useSeoMeta({
  title: () => (term.value ? `Search：${term.value}` : 'Search comics'),
})
</script>

<template>
  <div class="page-container inner-page search-page">
    <a
      :href="router.resolve('/').href"
      class="account-back"
      @click="goBack"
    ><AppIcon
      name="ArrowLeft"
      :size="16"
    />{{ t('Back') }}</a>
    <div class="account-heading">
      <h1>{{ t('Search comics') }}</h1>
      <button
        v-if="hasFilters"
        class="text-link"
        @click="clearFilters"
      >
        {{ t('Reset filters') }}
      </button>
    </div>
    <form
      class="reader-search"
      role="search"
      @submit.prevent="submit()"
    >
      <AppIcon name="Search" /><input
        v-model="search"
        type="search"
        maxlength="100"
        enterkeyhint="search"
        autocomplete="off"
        :aria-label="t('Search comic titles')"
        :placeholder="t('Search comic titles')"
      ><button
        class="button primary"
        type="submit"
      >
        {{ t('Search') }}
      </button>
    </form>
    <section
      class="search-section"
      aria-labelledby="search-categories-heading"
    >
      <div class="search-section-heading">
        <h2 id="search-categories-heading">
          {{ t('Categories') }}
        </h2>
      </div>
      <ApiState
        inline
        :pending="genreStatus === 'pending'"
        :error="genreError"
        @retry="refreshGenres()"
      />
      <div
        v-if="!genreError && genreStatus !== 'pending'"
        class="search-chips"
      >
        <button
          :class="{ active: !selectedGenre }"
          :aria-pressed="!selectedGenre"
          @click="selectGenre('')"
        >
          {{ t('All') }}
        </button>
        <button
          v-for="genre in (genreData || [])"
          :key="String(genre.id)"
          :class="{ active: selectedGenre === (repo.isMock ? genre.genre : String(genre.id)) }"
          :aria-pressed="selectedGenre === (repo.isMock ? genre.genre : String(genre.id))"
          @click="selectGenre(repo.isMock ? genre.genre || '' : String(genre.id))"
        >
          {{ genre.genre }}
        </button>
      </div>
    </section>
    <template v-if="!hasFilters">
      <ClientOnly>
        <section
          v-if="recent.length"
          class="search-section"
        >
          <div class="search-section-heading">
            <h2>{{ t('Recent searches') }}</h2>
            <button @click="clearHistory">
              {{ t('Clear history') }}
            </button>
          </div>
          <div class="search-chips">
            <button
              v-for="item in recent"
              :key="item"
              @click="submit(item)"
            >
              <AppIcon
                name="Clock"
                :size="14"
              />{{ t(item) }}
            </button>
          </div>
        </section>
      </ClientOnly>
      <section
        class="search-section"
        aria-labelledby="search-recommendations-heading"
      >
        <div class="search-section-heading">
          <h2 id="search-recommendations-heading">
            {{ t('Everyone is watching') }}
          </h2>
        </div>
        <ApiState
          inline
          :pending="popularStatus === 'pending'"
          :error="popularError"
          @retry="refreshPopular()"
        />
        <div
          v-if="!popularError && popularStatus !== 'pending' && popular?.length"
          class="comic-grid search-recommendations"
        >
          <ComicCard
            v-for="comic in popular"
            :key="comic.id"
            :comic="comic"
          />
        </div>
        <p
          v-else-if="!popularError && popularStatus === 'success'"
          class="empty-state"
        >
          {{ t('No comics yet') }}
        </p>
      </section>
    </template>
    <template v-else>
      <div class="search-section-heading result-heading search-section">
        <h2>{{ term ? `“${term}${t('” results')}` : selectedGenreName }}</h2>
        <span v-if="!error && status !== 'pending'">{{ t(resultPage?.total || 0) }} {{ t('comics') }}</span>
      </div>
      <ApiState
        v-if="status === 'pending'"
        pending
      />
      <div
        v-else-if="error"
        class="empty-state"
      >
        <h2>{{ t('Search is unavailable') }}</h2><p>{{ error.message }}</p>
        <button
          class="button primary"
          @click="refresh()"
        >
          {{ t('Try again') }}
        </button>
      </div>
      <div
        v-else-if="results?.length"
        class="comic-grid explore-grid"
      >
        <ComicCard
          v-for="comic in results"
          :key="comic.id"
          :comic="comic"
        />
      </div>
      <div
        v-else
        class="empty-state"
      >
        <AppIcon
          name="Search"
          :size="38"
        />
        <h2>{{ t('No matches this time') }}</h2>
        <p>{{ t('Try a shorter comic title or browse genres.') }}</p>
        <button
          class="button primary"
          @click="clearFilters"
        >
          {{ t('Back to search') }}
        </button>
      </div>
    </template>
    <ApiPagination
      v-if="hasFilters"
      :page="page"
      :total="resultPage?.total || 0"
      :pending="status === 'pending'"
      @change="page = $event"
    />
    <p
      v-if="storageFailed"
      class="account-local-note"
      role="status"
    >
      {{ t('Search history cannot be saved on this device.') }}
    </p>
  </div>
</template>

<style scoped>
.search-chips button.active {
  color: var(--orange);
  border-color: var(--orange);
  background: color-mix(in srgb, var(--orange) 10%, var(--surface));
}
.result-heading h2 { overflow-wrap: anywhere; min-width: 0; }
.result-heading > span { flex-shrink: 0; margin-left: 12px; }
</style>
