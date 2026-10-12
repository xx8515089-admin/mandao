<script setup lang="ts">
import type { Comic } from '~/types/comic'

const { t } = useLocale()
defineProps<{ comic: Comic, compact?: boolean, rank?: number }>()
</script>

<template>
  <article
    class="comic-card"
    :class="{ compact }"
  >
    <div class="cover-wrap">
      <ComicLink
        :comic="comic"
        class="cover-link"
        :aria-label="t(`View ${comic.title}`)"
      >
        <ComicArt
          :cover="comic.cover"
          :title="comic.title"
          :url="comic.coverUrl"
        />
        <span
          class="cover-badge"
          :class="{ completed: comic.status === 'Completed' }"
        >{{
          t(comic.status === 'Completed' ? 'End' : 'Up')
        }}</span>
        <strong
          v-if="rank"
          class="cover-rank"
        >{{ rank }}</strong>
      </ComicLink>
    </div>
    <div class="card-title-row">
      <ComicLink
        :comic="comic"
        class="card-title"
        :title="comic.title"
      >
        {{
          comic.title
        }}
      </ComicLink>
    </div>
    <p class="card-meta">
      {{ comic.genres.map((genre) => t(genre)).join(' · ') }}
    </p>
  </article>
</template>
