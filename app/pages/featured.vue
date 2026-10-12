<script setup lang="ts">
import { useComicRepository } from '~/services/comics'

definePageMeta({ alias: '/community' })
const { t, locale } = useLocale()
const { revision } = useAccount()
const repo = useComicRepository()
const {
  data: all,
  status,
  error,
  refresh,
} = await useAsyncData('featured-comics', () => repo.home(), { watch: [locale, revision] })
const picks = computed(() => all.value?.modules.flatMap(m => m.comics) || [])
const { data: trending, error: rankError, refresh: refreshRank } = await useAsyncData('featured-rank', () => repo.rank(), { watch: [locale, revision] })
useSeoMeta({ title: 'Featured · MANDO' })
</script>

<template>
  <div class="page-container featured-page">
    <header class="discover-heading">
      <AppBrand />
      <NuxtLink
        to="/search"
        class="icon-button"
        :aria-label="t('Search comics')"
      ><AppIcon name="Search" /></NuxtLink>
    </header>
    <div class="home-tabs">
      <NuxtLink to="/">{{ t('Discover') }}</NuxtLink><NuxtLink
        to="/featured"
        class="active"
      >{{ t('Featured') }}</NuxtLink>
    </div>
    <div
      v-if="status === 'pending'"
      class="empty-state"
      role="status"
    >
      {{ t('Loading comics…') }}
    </div>
    <div
      v-else-if="error"
      class="empty-state"
    >
      <p>{{ error.message }}</p>
      <button
        class="button primary"
        @click="refresh()"
      >
        {{ t('Try again') }}
      </button>
    </div>
    <template v-else>
      <p
        v-if="all?.notice"
        class="account-local-note"
      >
        {{ t(all.notice) }}
      </p>
      <section class="catalog-section">
        <SectionHeading
          :title="all?.notice ? t('Discover') : t('Featured')"
          to="/explore?sort=rating"
          :label="t('See all')"
        />
        <div class="catalog-rail">
          <ComicCard
            v-for="(comic, index) in picks"
            :key="comic.id"
            :comic="comic"
            :rank="index + 1"
          />
        </div>
      </section>
      <section class="catalog-section">
        <SectionHeading
          :title="t('Top Ranking')"
          to="/explore?sort=popular"
          :label="t('See all')"
        />
        <ApiState
          :error="rankError"
          @retry="refreshRank()"
        /><div class="comic-grid">
          <ComicCard
            v-for="comic in trending"
            :key="comic.id"
            :comic="comic"
          />
        </div>
      </section>
    </template>
  </div>
</template>
