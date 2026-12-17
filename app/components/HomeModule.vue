<script setup lang="ts">
import type { HomeModule, HomeWeekDay, WeekDay } from '~/types/home'
import { homeCollectionPath } from '~/utils/homeCollection'

const props = defineProps<{ module: HomeModule, groupId?: string, week?: HomeWeekDay[], weekDay?: WeekDay, pending?: boolean, error?: unknown, priority?: boolean }>()
defineEmits<{ retry: [], selectWeek: [day: WeekDay] }>()
const { t } = useLocale()
const { remember } = useHomeCollection()
const title = computed(() => props.module.title || props.module.groupTitle || (props.module.source === 'rank' ? 'Top Ranking' : props.module.source === 'week' ? 'Weekly recommendations' : ''))
function rememberCollection() {
  remember({ id: props.module.id, title: title.value, groupId: props.groupId, source: props.module.source, comics: props.module.comics })
}
</script>

<template>
  <section
    v-if="module.comics.length || module.source !== 'init'"
    class="home-module"
    :class="[`home-module--${module.layout}`, { 'catalog-section': module.layout !== 'hero' }]"
    :data-home-module="module.id"
    :data-home-style="module.style ?? 'default'"
    :data-home-layout="module.layout"
    :data-home-source="module.source"
  >
    <ComicCarousel
      v-if="module.layout === 'hero'"
      :comics="module.comics"
      :priority="priority"
    />
    <template v-else>
      <SectionHeading
        v-if="title"
        :title="title"
        :to="!module.canSeeAll || module.source === 'week' || pending || error ? undefined : homeCollectionPath(module.id)"
        :label="t('See all')"
        @navigate="rememberCollection"
      />
      <ApiState
        v-if="module.layout !== 'weekly'"
        inline
        :error="error"
        :pending="pending"
        @retry="$emit('retry')"
      />
      <HomeWeekly
        v-if="module.layout === 'weekly'"
        :days="week"
        :day="weekDay || 1"
        :pending="pending"
        :error="error"
        @select="$emit('selectWeek', $event)"
        @retry="$emit('retry')"
      />
      <template v-else-if="!pending && !error">
        <div
          v-if="module.layout === 'rail' || module.layout === 'grid'"
          :class="module.layout === 'grid' ? 'comic-grid' : 'catalog-rail'"
        >
          <ComicCard
            v-for="(comic, index) in module.comics"
            :key="index"
            :comic="comic"
            :compact="module.layout === 'rail'"
          />
        </div>
        <div
          v-else-if="module.layout === 'ranked'"
          class="ranking-rail"
        >
          <ComicLink
            v-for="(comic, index) in module.comics"
            :key="index"
            :comic="comic"
          >
            <span class="ranking-number">{{ index + 1 }}</span>
            <ComicArt
              :cover="comic.cover"
              :url="comic.coverUrl"
              :title="comic.title"
            />
            <div class="home-ranked-copy">
              <h3>{{ comic.title }}</h3>
              <p>{{ comic.genres.map(genre => t(genre)).join(' · ') }}</p>
            </div>
          </ComicLink>
        </div>
        <div
          v-else-if="module.layout === 'list'"
          class="home-detail-list"
          :style="{ '--home-list-rows': Math.min(3, module.comics.length) }"
          role="group"
          :aria-label="title"
          tabindex="0"
        >
          <ComicLink
            v-for="(comic, index) in module.comics"
            :key="index"
            :comic="comic"
          >
            <ComicArt
              :cover="comic.cover"
              :url="comic.coverUrl"
              :title="comic.title"
            />
            <div class="home-detail-copy">
              <h3>{{ comic.title }}</h3>
              <p
                v-if="comic.genres.length"
                class="home-module-genres"
              >
                {{ comic.genres.map(genre => t(genre)).join(' · ') }}
              </p>
              <p
                v-if="comic.description"
                class="home-module-description"
              >
                {{ comic.description }}
              </p>
            </div>
          </ComicLink>
        </div>
        <div
          v-else-if="module.layout === 'wide'"
          class="home-wide-rail"
        >
          <ComicLink
            v-for="(comic, index) in module.comics"
            :key="index"
            :comic="comic"
            class="home-wide-card"
          >
            <div class="home-wide-art">
              <ComicArt
                :cover="comic.cover"
                :url="comic.bannerUrl || comic.coverUrl"
                :title="comic.title"
              />
            </div>
            <h3>{{ comic.title }}</h3>
            <p class="home-module-genres">
              {{ comic.genres.map(genre => t(genre)).join(' · ') }}
            </p>
          </ComicLink>
        </div>
        <p
          v-if="module.source !== 'init' && !module.comics.length"
          class="empty-state"
        >
          {{ t('No comics yet') }}
        </p>
      </template>
    </template>
  </section>
</template>

<style scoped>
.home-module--hero + .home-module--hero { margin-top: 18px; }
.home-ranked-copy,
.home-detail-copy { min-width: 0; }
.home-ranked-copy h3,
.home-detail-copy h3,
.home-wide-card h3 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.home-detail-list {
  display: grid;
  grid-template-rows: repeat(var(--home-list-rows), 100px);
  grid-auto-flow: column;
  grid-auto-columns: 92%;
  gap: 12px 16px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;
  padding-bottom: 10px;
}
.home-detail-list > a {
  display: flex;
  gap: 12px;
  align-items: center;
  min-width: 0;
  scroll-snap-align: start;
  border-radius: 10px;
}
.home-detail-list .comic-art { width: 70px; height: 100px; flex-shrink: 0; border-radius: 10px; }
.home-detail-list .home-module-genres {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.home-detail-copy { flex: 1; }
.home-detail-copy h3,
.home-wide-card h3 { font-size: 13px; font-weight: 500; line-height: 1.5; }
.home-module-genres { color: var(--muted); font-size: 10px; margin-top: 5px; }
.home-module-description {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.7;
  margin-top: 6px;
}
.home-wide-rail {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 82%;
  gap: 14px;
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  padding-bottom: 3px;
}
.home-wide-card { min-width: 0; scroll-snap-align: start; }
.home-wide-art { aspect-ratio: 16 / 10; border-radius: 14px; overflow: hidden; margin-bottom: 10px; }
@media (min-width: 900px) {
  .home-detail-list,
  .home-wide-rail {
    grid-auto-columns: calc((100% - 32px) / 3);
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
  }
}
</style>
