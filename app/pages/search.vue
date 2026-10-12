<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { queryText } from '~/utils/catalog'

const { t, locale } = useLocale()
const { revision } = useAccount()
const route = useRoute()
const repo = useComicRepository()
const { data: genreData } = await useAsyncData('search-genres', () => repo.genres(), { watch: [locale] })
const page = ref(1)
const term = computed(() => queryText(route.query.q).trim().slice(0, 100))
const search = ref(term.value)
const recent = ref<string[]>([])
const searchKey = 'mando-search-history-v1'
const storageFailed = ref(false)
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
  page.value = 1
  search.value = value
  remember(value)
})
function submit(value = search.value) {
  navigateTo({ path: '/search', query: value.trim() ? { q: value.trim().slice(0, 100) } : {} })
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
} = await useAsyncData(
  'search-results',
  () =>
    term.value ? repo.page({ search: term.value }, page.value) : Promise.resolve({ list: [], total: 0 }),
  { watch: [term, page, locale, revision] },
)
const results = computed(() => resultPage.value?.list || [])
const { data: popular, error: popularError } = await useAsyncData('search-popular', () =>
  repo.rank(), { watch: [locale, revision] },
)
useSeoMeta({
  title: () => (term.value ? `Search：${term.value} · MANDO` : 'Search comics · MANDO'),
})
</script>

<template>
  <div class="page-container inner-page search-page">
    <div class="account-heading">
      <h1>{{ t('Search comics') }}</h1>
      <NuxtLink to="/explore">{{ t('Browse genres') }}<AppIcon
        name="ChevronRight"
        :size="16"
      /></NuxtLink>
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
    <template v-if="!term">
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
      <section class="search-section">
        <div class="search-section-heading">
          <h2>
            <AppIcon
              name="Flame"
              :size="20"
            />{{ t('Popular searches') }}
          </h2>
          <span>{{ t('Popular in the catalog') }}</span>
        </div>
        <p
          v-if="popularError"
          class="account-local-note"
        >
          {{ t('Popular titles are unavailable. You can still search the catalog.') }}
        </p>
        <div
          v-else
          class="search-popular"
        >
          <button
            v-for="(comic, index) in (popular || []).slice(0, 6)"
            :key="comic.id"
            @click="submit(comic.title)"
          >
            <span>{{ t(String(index + 1).padStart(2, '0')) }}</span><strong>{{ comic.title }}</strong><AppIcon
              name="Search"
              :size="15"
            />
          </button>
        </div>
      </section>
      <section class="search-section">
        <div class="search-section-heading">
          <h2>{{ t('Explore a genre') }}</h2>
        </div>
        <div class="search-chips">
          <button
            v-for="genre in (genreData || [])"
            :key="String(genre.id)"
            @click="navigateTo({ path: '/explore', query: { genre: genre.genre } })"
          >
            {{ genre.genre }}
          </button>
        </div>
      </section>
    </template>
    <template v-else>
      <div class="search-section-heading result-heading">
        <h2>“{{ t(term) }}{{ t('” results') }}</h2>
        <span v-if="!error && status !== 'pending'">{{ t(resultPage?.total || 0) }} {{ t('comics') }}</span>
      </div>
      <div
        v-if="status === 'pending'"
        class="empty-state"
        role="status"
      >
        {{ t('Searching…') }}
      </div>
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
          @click="submit('')"
        >
          {{ t('Back to search') }}
        </button>
      </div>
    </template>
    <ApiPagination
      v-if="term"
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
