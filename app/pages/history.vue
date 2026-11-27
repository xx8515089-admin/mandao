<script setup lang="ts">
import { historyResumeChapter as resumeChapter } from '~/utils/library'

const { t, localeTag } = useLocale()

const { data: recentData, error, refresh, status, page, total } = useRecentLibrary()
const { history, resumeRoute, storageAvailable } = useLibrary()
const recent = computed(() => recentData.value.list)
function readTime(id: string) {
  const value = history.value[id]?.updatedAt
  return value
    ? new Intl.DateTimeFormat(localeTag.value, {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(value))
    : ''
}
useSeoMeta({ title: 'Reading history · MANDO' })
</script>

<template>
  <div class="page-container inner-page reader-account">
    <NuxtLink
      class="account-back"
      to="/account"
    ><AppIcon
      name="ArrowLeft"
      :size="16"
    />{{ t('Account') }}</NuxtLink>
    <div class="account-heading">
      <h1>{{ t('Reading history') }}</h1>
      <span>{{ t('Most recently read') }}</span>
    </div>
    <ApiState
      v-if="status === 'pending' && !recent.length"
      pending
    />
    <div
      v-else-if="error && !recent.length"
      class="empty-state"
    >
      <h2>{{ t('Reading history is unavailable') }}</h2>
      <button
        class="button primary"
        @click="refresh()"
      >
        {{ t('Try again') }}
      </button>
    </div>
    <ClientOnly v-else>
      <template v-if="recent.length">
        <NuxtLink
          class="history-continue"
          :to="resumeRoute(recent[0]!.id, resumeChapter(recent[0]!, history[recent[0]!.id]))"
        ><AppIcon name="BookOpen" /><span><small>{{ t('CONTINUE READING') }}</small><strong>{{ t(recent[0]!.title) }} ·
          {{ t(`Ch. ${resumeChapter(recent[0]!, history[recent[0]!.id])}`) }}</strong></span><AppIcon name="ArrowRight" /></NuxtLink>
        <div class="history-list">
          <article
            v-for="comic in recent"
            :key="comic.id"
            class="history-item"
          >
            <ComicLink
              :comic="comic"
              :aria-label="t(`View ${comic.title}`)"
            >
              <ComicArt
                :cover="comic.cover"
                :url="comic.coverUrl"
                :title="comic.title"
              />
            </ComicLink>
            <div class="history-copy">
              <time :datetime="history[comic.id]?.updatedAt">{{ t(readTime(comic.id)) }}</time><ComicLink :comic="comic">
                <h2>{{ comic.title }}</h2>
              </ComicLink>
              <p>
                {{ t('Last read · Ch.') }} {{ t(resumeChapter(comic, history[comic.id])) }}
                <span v-if="comic.chapters > 0">/ {{ t(comic.chapters) }}</span>
              </p>
              <progress
                v-if="comic.chapters > 0"
                :value="resumeChapter(comic, history[comic.id]) || 0"
                :max="comic.chapters"
                :aria-label="t(`${comic.title} chapter progress`)"
              /><NuxtLink
                class="history-read"
                :to="resumeRoute(comic.id, resumeChapter(comic, history[comic.id]))"
              >{{ t('Continue reading') }}<AppIcon
                name="ArrowRight"
                :size="15"
              /></NuxtLink>
            </div>
          </article>
        </div>
      </template>
      <div
        v-else
        class="empty-state"
      >
        <AppIcon
          name="History"
          :size="40"
        />
        <h2>{{ t('Your next story starts here') }}</h2>
        <p>{{ t('Open a comic and your recently read chapters will appear here.') }}</p>
        <NuxtLink
          to="/explore"
          class="button primary"
        >{{ t('Explore comics') }}</NuxtLink>
      </div>
      <template #fallback>
        <ApiState pending />
      </template>
    </ClientOnly>
    <ApiPagination
      :page="page"
      :total="total"
      :pending="status === 'pending'"
      @change="page = $event"
    />
    <p v-if="recentData?.unavailable">
      {{ t('Some previously read comics are unavailable.') }}
      <button @click="refresh()">
        {{ t('Try again') }}
      </button>
    </p>
    <p class="account-local-note">
      {{
        t(
          storageAvailable
            ? 'Saved on this device. Continue reading from your last chapter.'
            : 'Device storage is unavailable. History lasts for this session only.',
        )
      }}
    </p>
  </div>
</template>
