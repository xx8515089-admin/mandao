<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { contentError } from '~/utils/contentError'
import { resumeChapter } from '~/utils/library'

const { t, date } = useLocale()
definePageMeta({ key: route => route.path, alias: ['/detail/:slug'] })
const route = useRoute()
const repo = useComicRepository()
const preview = useComicPreview()
const slug = computed(() => String(route.params.slug))
const detailKey = computed(() => `comic-${preview.context.value}-${slug.value}`)
const request = useAsyncData(
  detailKey,
  async () => ({ key: detailKey.value, comic: await repo.get(slug.value) }),
  { lazy: true },
)
const { data: result, error, status, refresh } = request
const detail = computed(() => result.value?.key === detailKey.value ? result.value.comic : undefined)
const comic = computed(() => detail.value || preview.find(slug.value))
const genres = computed(() => comic.value?.genres.filter(genre => genre.trim()) || [])
const pending = computed(() => status.value === 'pending' || status.value === 'idle')
if (import.meta.server) {
  await request
  if (error.value || !detail.value) throw createError(contentError(error.value, 'this comic'))
}
const { favorites, history, resumeRoute, toggle, saving, hydrateCollected, error: saveError } = useLibrary()
watch(detail, (value) => {
  if (value) hydrateCollected(value.id, Boolean(value.collected))
}, { immediate: true })
const resume = computed(() =>
  detail.value ? resumeChapter(detail.value, history.value[detail.value.id]) : null,
)
const { openSheet } = useSheet()
const { onChapterClick, isLocked, openingChapter, chapterNavigationError } = useChapterNavigation(() => comic.value)
const detailTab = ref('Sneak Peek')
const detailTabs = ['Sneak Peek', 'Episodes', 'More Like This']
const {
  data: related,
  error: relatedError,
  refresh: refreshRelated,
  status: relatedStatus,
} = useAsyncData(
  () => `related-${detailKey.value}`,
  async () => ({ key: detailKey.value, comics: await repo.similar(slug.value) }),
  { server: false, lazy: true },
)
const recommendations = computed(() =>
  (related.value?.key === detailKey.value ? related.value.comics : []).filter(item => item.id !== slug.value),
)
const reversed = ref(false)
const chapterLimit = ref(24)
const chapters = computed(() => {
  const entries = (detail.value?.chapterList || []).map((chapter, index) => ({ ...chapter, position: index + 1 }))
  return (reversed.value ? entries.reverse() : entries).slice(0, chapterLimit.value)
})
useSeoMeta({
  title: () => `${comic.value?.title || 'Comic details'} · MANDO`,
  description: () => comic.value?.description,
})
</script>

<template>
  <div
    class="page-container inner-page detail-page"
  >
    <ChapterNavigationFeedback
      :pending="openingChapter"
      :error="chapterNavigationError"
      @dismiss="chapterNavigationError = ''"
    />
    <header class="detail-topline">
      <NuxtLink
        to="/"
        class="icon-button"
        :aria-label="t('Discover')"
      ><AppIcon name="ArrowLeft" /></NuxtLink>
      <button
        class="icon-button"
        :aria-label="t('Comments')"
        @click="openSheet('comments')"
      >
        <AppIcon name="MessageSquare" />
      </button>
    </header>
    <ApiState
      v-if="!comic"
      :error="error"
      :pending="pending"
      @retry="refresh()"
    />
    <template v-if="comic">
      <section class="detail-hero">
        <div class="detail-cover">
          <ComicArt
            :cover="comic.cover"
            :title="comic.title"
            :url="comic.coverUrl"
          />
        </div>
        <div class="detail-info">
          <h1>{{ comic.title }}</h1>
          <div
            v-if="genres.length"
            class="detail-genres"
          >
            <NuxtLink
              v-for="genre in genres"
              :key="genre"
              :to="{ path: '/explore', query: { genre: comic.genreIds?.[genre] || genre, genre_name: genre } }"
            >{{
              t(genre)
            }}</NuxtLink>
          </div>
          <button
            class="detail-rating"
            :aria-label="t('Rate this comic')"
            @click="openSheet('rating')"
          >
            <AppIcon
              v-for="star in 5"
              :key="star"
              name="Star"
              :size="15"
            /><span>{{
              (comic.rating / 2).toFixed(1)
            }}</span>
          </button>
          <button
            class="button outline detail-save"
            :disabled="saving || !detail"
            :aria-busy="saving"
            :aria-pressed="favorites.includes(comic.id)"
            @click="toggle(comic.id)"
          >
            <AppIcon
              :name="favorites.includes(comic.id) ? 'Check' : 'Plus'"
              :size="15"
            />{{
              t(favorites.includes(comic.id) ? 'Saved' : 'Save to library')
            }}
          </button>
        </div>
      </section>
      <h2 class="introduction-heading">
        {{ t('Introduction') }}
      </h2>
      <p
        v-if="saveError"
        role="alert"
      >
        {{ saveError }}
      </p>
      <NuxtLink
        :to="`/account/characters?comic=${comic.id}`"
        class="text-link"
      >{{ t('AI Characters') }}</NuxtLink>
      <ComicDescription
        v-if="comic.description.trim()"
        :key="comic.id"
        :text="comic.description"
      />
      <div
        class="section-tabs detail-tabs"
        role="group"
        :aria-label="t('Comic details')"
      >
        <button
          v-for="item in detailTabs"
          :key="item"
          :class="{ active: detailTab === item }"
          :aria-pressed="detailTab === item"
          @click="detailTab = item"
        >
          {{ t(item) }}
        </button>
      </div>
      <ApiState
        v-if="detailTab !== 'More Like This'"
        :error="error"
        :pending="pending"
        @retry="refresh()"
      />
      <ComicChapterPreview
        v-if="detail"
        :comic="detail"
        :active="detailTab === 'Sneak Peek'"
        :read-to="resume ? resumeRoute(comic.id, resume) : undefined"
      />
      <section v-if="detailTab === 'More Like This'">
        <ApiState
          v-if="relatedStatus === 'pending' || relatedStatus === 'idle'"
          pending
        />
        <div
          v-else-if="relatedError"
          class="empty-state"
        >
          <p>{{ t('Unable to load comics') }}</p>
          <button
            class="button primary"
            @click="refreshRelated()"
          >
            {{ t('Try again') }}
          </button>
        </div>
        <div
          v-else-if="recommendations.length"
          class="comic-grid"
        >
          <ComicCard
            v-for="item in recommendations"
            :key="item.id"
            :comic="item"
          />
        </div>
        <NuxtLink
          v-else
          class="button outline"
          to="/genres"
        >{{ t('Browse all comics') }}</NuxtLink>
      </section>
      <section
        v-else-if="detailTab === 'Episodes' && detail"
        class="chapter-section"
      >
        <div class="section-heading">
          <h2>
            {{ t('Chapters') }}<span class="heading-subtitle">{{ comic.chapters }}</span>
          </h2>
          <button
            class="text-link"
            :aria-pressed="reversed"
            @click="reversed = !reversed"
          >
            <AppIcon
              name="SlidersHorizontal"
              :size="15"
            />{{
              t(reversed ? 'Newest first' : 'Oldest first')
            }}
          </button>
        </div>
        <p class="chapter-note">
          {{ t(comic.status) }} · {{ date(comic.updatedAt) }}
        </p>
        <p
          v-if="!comic.chapters"
          class="empty-state"
        >
          {{ t('Chapters coming soon') }}
        </p>
        <div
          v-else
          class="episode-list"
        >
          <NuxtLink
            v-for="chapter in chapters"
            :key="chapter.id"
            :to="resumeRoute(comic.id, chapter.position)"
            class="episode-card"
            :class="{ visited: history[comic.id] && chapter.position === resume }"
            @click.capture="onChapterClick($event, chapter.position)"
          >
            <ComicArt
              :cover="repo.isMock ? comic.cover : -1"
              :url="chapter.coverUrl"
              :title="chapter.title || `${t('Ch.')} ${chapter.number}`"
            />
            <div class="episode-copy">
              <span class="episode-number">{{ t('Ch.') }} {{ chapter.number }}</span>
              <h3>{{ chapter.title || `${t('Ch.')} ${chapter.number}` }}</h3>
              <time
                v-if="chapter.date"
                :datetime="chapter.date"
              >{{ date(chapter.date) }}</time>
            </div>
            <AppIcon
              v-if="isLocked(chapter)"
              name="Lock"
              :size="15"
            />
          </NuxtLink>
        </div>
        <div
          v-if="chapterLimit < comic.chapters"
          class="load-more"
        >
          <button
            class="button outline"
            @click="chapterLimit += 24"
          >
            {{ t('Load more') }}<AppIcon
              name="ChevronDown"
              :size="16"
            />
          </button>
        </div>
      </section>
      <footer
        v-if="detail"
        class="detail-reading-bar"
      >
        <NuxtLink
          v-if="resume"
          :to="resumeRoute(comic.id, resume)"
          class="button primary"
          @click.capture="onChapterClick($event, resume)"
        >{{ t(history[comic.id] ? 'Continue reading' : 'Start reading')
        }}<AppIcon
          name="ArrowRight"
          :size="17"
        /></NuxtLink>
        <button
          v-else
          class="button primary"
          disabled
        >
          {{ t('Chapters coming soon') }}
        </button>
      </footer>
    </template>
  </div>
</template>
