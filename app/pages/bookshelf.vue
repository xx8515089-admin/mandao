<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { recentComics, resumeChapter } from '~/utils/library'

definePageMeta({ alias: '/label' })
const { t, locale } = useLocale()
const { loggedIn, revision } = useAccount()
const repo = useComicRepository()
const { favorites, history, storageAvailable } = useLibrary()
const { openSheet } = useSheet()
const tab = ref('recent')
const savedPage = ref(1)
const { data: recentData, error: recentError, refresh: refreshRecent, status: recentStatus, page: recentPage, total: recentTotal } = await useRecentLibrary()
const { data: collection, error: savedError, refresh: refreshSaved, status: savedStatus } = await useAsyncData('collection-comics', async () => {
  if (repo.isMock) return { list: (await repo.list()).filter(c => favorites.value.includes(c.id)), total: favorites.value.length }
  if (!loggedIn.value || tab.value !== 'saved') return { list: [], total: 0 }
  return repo.collection(savedPage.value)
}, { watch: [loggedIn, revision, locale, savedPage, tab, favorites] })
const saved = computed(() => collection.value?.list || [])
const recent = computed(() => recentComics(recentData.value?.list || [], history.value))
const shown = computed(() => tab.value === 'saved' ? saved.value : recent.value)
const error = computed(() => tab.value === 'saved' ? savedError.value : recentError.value)
const status = computed(() => tab.value === 'saved' ? savedStatus.value : recentStatus.value)
const refresh = () => tab.value === 'saved' ? refreshSaved() : refreshRecent()
useSeoMeta({ title: 'Library · MANDO' })
</script>

<template>
  <div class="page-container inner-page">
    <header class="page-heading">
      <div>
        <span class="page-kicker">MANDO</span>
        <h1>{{ t('Library') }}</h1>
      </div>
      <NuxtLink
        to="/history"
        class="icon-button"
        :aria-label="t('View reading history')"
      ><AppIcon name="History" /></NuxtLink>
    </header>
    <div class="section-tabs">
      <button
        :class="{ active: tab === 'recent' }"
        :aria-pressed="tab === 'recent'"
        @click="tab = 'recent'"
      >
        {{ t('Current Reads') }}<span>{{ recent.length }}</span>
      </button>
      <button
        :class="{ active: tab === 'saved' }"
        :aria-pressed="tab === 'saved'"
        @click="tab = 'saved'"
      >
        {{ t('Saved') }}<span>{{ saved.length }}</span>
      </button>
    </div>
    <div class="library-summary">
      <span>{{ t(tab === 'recent' ? 'Comics read' : 'Saved comics') }}</span>
      <button
        v-if="!loggedIn"
        class="text-link"
        @click="openSheet('login')"
      >
        {{ t('Sign in') }}<AppIcon
          name="ArrowRight"
          :size="14"
        />
      </button>
    </div>
    <div
      v-if="status === 'pending'"
      class="empty-state"
      role="status"
    >
      {{ t('Loading your library…') }}
    </div>
    <div
      v-else-if="error"
      class="empty-state"
    >
      <h2>{{ t('Your library is unavailable') }}</h2>
      <button
        class="button primary"
        @click="refresh()"
      >
        {{ t('Try again') }}
      </button>
    </div>
    <ClientOnly v-else>
      <div
        v-if="shown.length"
        class="comic-grid"
      >
        <div
          v-for="comic in shown"
          :key="comic.id"
        >
          <ComicCard :comic="comic" />
          <NuxtLink
            v-if="tab === 'recent'"
            :to="'/read/' + comic.id + '/' + resumeChapter(comic, history[comic.id])"
            class="reading-resume"
          >{{ t('Continue · Ch.') }} {{ resumeChapter(comic, history[comic.id])
          }}<AppIcon
            name="ArrowRight"
            :size="13"
          /></NuxtLink>
        </div>
      </div>
      <div
        v-else
        class="empty-state library-empty"
      >
        <div class="empty-illustration">
          <AppIcon
            name="BookOpen"
            :size="36"
          />
        </div>
        <h2>
          {{ t(tab === 'saved' ? 'Your next favorite is out there' : 'No reading history yet') }}
        </h2>
        <p>{{ t('Start a comic and pick up where you left off next time.') }}</p>
        <NuxtLink
          to="/genres"
          class="button primary"
        >{{ t('Find your next read') }}<AppIcon
          name="ArrowRight"
          :size="16"
        /></NuxtLink>
      </div>
      <template #fallback>
        <div class="empty-state">
          {{ t('Loading your library…') }}
        </div>
      </template>
    </ClientOnly>
    <ApiPagination
      v-if="tab === 'saved'"
      :page="savedPage"
      :total="collection?.total || 0"
      :pending="status === 'pending'"
      @change="savedPage = $event"
    />
    <ApiPagination
      v-else
      :page="recentPage"
      :total="recentTotal"
      :pending="status === 'pending'"
      @change="recentPage = $event"
    />
    <p class="storage-note">
      {{
        t(
          storageAvailable
            ? 'Saved comics sync with your account. Reading progress stays on this device.'
            : 'Device storage is unavailable. Progress lasts for this session only.',
        )
      }}
    </p>
  </div>
</template>
