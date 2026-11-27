<script setup lang="ts">
import type { Comic } from '~/types/comic'

const props = defineProps<{ knownComics: Comic[] }>()
const { t } = useLocale()
const { history, historyRoute, resumeRoute } = useLibrary()
const entries = computed(() => {
  const known = new Map(props.knownComics.map(comic => [comic.id, comic]))
  return Object.entries(history.value)
    .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 10)
    .map(([id, progress]) => ({ id, progress, comic: progress.comic || known.get(id) }))
})
</script>

<template>
  <section
    v-if="entries.length"
    class="catalog-section continue-reading"
    aria-labelledby="continue-reading-title"
  >
    <SectionHeading
      id="continue-reading-title"
      :title="t('Continue reading')"
      :to="historyRoute('/history')"
      :label="t('See all')"
    />
    <div class="catalog-rail">
      <NuxtLink
        v-for="entry in entries"
        :key="entry.id"
        :to="resumeRoute(entry.id, entry.progress.chapter)"
        class="continue-card"
      >
        <div class="continue-cover">
          <ComicArt
            :cover="entry.comic?.cover ?? -1"
            :url="entry.comic?.coverUrl"
            :title="entry.comic?.title || `#${entry.id}`"
          />
          <span class="continue-chapter">{{ t('Ch.') }} {{ entry.progress.chapter }}</span>
          <span
            v-if="entry.progress.position?.percent !== undefined"
            class="continue-progress"
            role="progressbar"
            :aria-label="t('Continue reading')"
            :aria-valuenow="Math.round(entry.progress.position.percent * 100)"
            :aria-valuemin="0"
            :aria-valuemax="100"
          ><span :style="{ width: `${entry.progress.position.percent * 100}%` }" /></span>
        </div>
        <h3 :title="entry.comic?.title">{{ entry.comic?.title || `#${entry.id}` }}</h3>
        <p>{{ entry.comic?.genres.map(genre => t(genre)).join(' · ') }}</p>
      </NuxtLink>
    </div>
  </section>
</template>

<style scoped>
.continue-card { display: block; min-width: 0; scroll-snap-align: start; }
.continue-cover { position: relative; border-radius: 12px; overflow: hidden; }
.continue-cover .comic-art { aspect-ratio: 0.69; width: 100%; }
.continue-chapter { position: absolute; inset: auto 0 0; padding: 22px 8px 11px; background: linear-gradient(transparent, #000d); color: #fff; font-size: 10px; }
.continue-progress { position: absolute; left: 8px; right: 8px; bottom: 5px; height: 3px; border-radius: 4px; background: #ffffff40; overflow: hidden; }
.continue-progress > span { display: block; height: 100%; background: var(--orange); border-radius: inherit; }
.continue-card h3 { margin-top: 8px; font-size: 11px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.continue-card p { margin-top: 4px; font-size: 9px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
