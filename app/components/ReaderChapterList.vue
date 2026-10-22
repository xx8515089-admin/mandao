<script setup lang="ts">
const { t } = useLocale()
const route = useRoute()
const { data: comic, ensure, status, error, refresh } = useReaderComic(String(route.params.slug))
onMounted(() => {
  void ensure().catch(() => { /* ApiState provides retry. */ })
})
const { onChapterClick, isLocked, openingChapter, chapterNavigationError } = useChapterNavigation(() => comic.value, ensure)
const reversed = ref(false)
const chapters = computed(() => {
  const entries = (comic.value?.chapterList || []).map((chapter, index) => ({ ...chapter, position: index + 1 }))
  return reversed.value ? entries.reverse() : entries
})
</script>

<template>
  <ChapterNavigationFeedback
    :pending="openingChapter"
    :error="chapterNavigationError"
    @dismiss="chapterNavigationError = ''"
  />
  <ApiState
    :pending="status === 'pending' || (!comic && status === 'idle')"
    :error="error"
    @retry="refresh()"
  />
  <template v-if="comic">
    <div class="chapter-sheet-toolbar">
      <span>{{ comic.title }}</span><button
        class="text-link"
        :aria-pressed="reversed"
        @click="reversed = !reversed"
      >
        {{ t(reversed ? 'Newest first' : 'Oldest first') }}<AppIcon
          name="SlidersHorizontal"
          :size="16"
        />
      </button>
    </div>
    <div class="episode-list">
      <NuxtLink
        v-for="chapter in chapters"
        :key="chapter.id"
        :to="`/read/${comic.id}/${chapter.position}`"
        class="episode-card"
        :class="{ visited: String(chapter.position) === route.params.chapter }"
        :aria-current="String(chapter.position) === route.params.chapter ? 'page' : undefined"
        @click.capture="onChapterClick($event, chapter.position)"
      >
        <ComicArt
          :cover="comic.cover"
          :url="chapter.coverUrl"
          :title="chapter.title || `${t('Ch.')} ${chapter.number}`"
        />
        <div class="episode-copy">
          <span class="episode-number">{{ t('Ch.') }} {{ chapter.number }}</span>
          <h3>{{ chapter.title || `${t('Ch.')} ${chapter.number}` }}</h3>
        </div>
        <AppIcon
          v-if="isLocked(chapter)"
          name="Lock"
          :size="15"
        />
      </NuxtLink>
    </div>
    <p v-if="!chapters.length">
      {{ t('Chapters coming soon') }}
    </p>
  </template>
</template>
