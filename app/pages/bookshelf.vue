<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { historyResumeChapter as resumeChapter } from '~/utils/library'

definePageMeta({ alias: '/label' })
const { t, locale } = useLocale()
const { loggedIn, revision } = useAccount()
const repo = useComicRepository()
const { favorites, history, historyKey, resumeRoute, hydrateCollected, collectionVersion, removeHistory, removeCollected, saving, error: editError } = useLibrary()
const tab = ref('recent')
const editing = ref(false)
const selectedIds = ref<string[]>([])
const deleting = ref(false)
function finishEditing() {
  editing.value = false
  selectedIds.value = []
  editError.value = ''
}
watch([tab, revision, historyKey], finishEditing)
const { openSheet } = useSheet()
watch([tab, loggedIn], ([selected, authenticated]) => {
  if (selected === 'saved' && !authenticated && !repo.isMock) openSheet('login')
})
const savedPage = ref(1)
const savedScope = computed(() => JSON.stringify([loggedIn.value, revision.value, locale.value]))
const collectionKey = computed(() => `collection-comics:${savedScope.value}:${savedPage.value}`)
const lastSavedCount = ref<{ scope: string, total: number }>()
watch(savedScope, () => {
  savedPage.value = 1
}, { flush: 'sync' })
const { data: recentData, error: recentError, refresh: refreshRecent, status: recentStatus, page: recentPage, total: recentTotal } = useRecentLibrary()
const { data: collectionData, error: savedError, refresh: refreshSaved, status: savedStatus } = useAsyncData(collectionKey, async () => {
  const key = collectionKey.value
  const version = collectionVersion.value
  const result = repo.isMock
    ? { list: (await repo.list()).filter(c => favorites.value.includes(c.id)), total: favorites.value.length }
    : loggedIn.value ? await repo.collection(savedPage.value) : { list: [], total: 0 }
  if (!repo.isMock && key === collectionKey.value && version === collectionVersion.value) {
    result.list.forEach(comic => hydrateCollected(comic.id, true))
  }
  return { key, ...result }
}, { watch: [collectionVersion, ...(repo.isMock ? [favorites] : [])], lazy: true })
const collection = computed(() => collectionData.value?.key === collectionKey.value ? collectionData.value : undefined)
watch(collection, (value) => {
  if (value) lastSavedCount.value = { scope: savedScope.value, total: value.total }
}, { immediate: true })
const saved = computed(() => (collection.value?.list || []).filter(comic => favorites.value.includes(comic.id)))
const savedTotal = computed(() => collection.value?.total ?? (lastSavedCount.value?.scope === savedScope.value ? lastSavedCount.value.total : undefined))
const recent = computed(() => recentData.value.list)
const shown = computed(() => tab.value === 'saved' ? saved.value : recent.value)
const error = computed(() => tab.value === 'saved' ? savedError.value : recentError.value)
const status = computed(() => tab.value === 'saved' ? savedStatus.value : recentStatus.value)
const refresh = () => tab.value === 'saved' ? refreshSaved() : refreshRecent()
const allSelected = computed(() => shown.value.length > 0 && shown.value.every(comic => selectedIds.value.includes(comic.id)))
const busy = computed(() => deleting.value || saving.value)
function toggleSelection(id: string) {
  selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter(value => value !== id) : [...selectedIds.value, id]
}
function selectAll() {
  selectedIds.value = allSelected.value ? [] : shown.value.map(comic => comic.id)
}
async function deleteSelected() {
  if (busy.value || !selectedIds.value.length) return
  const ids = selectedIds.value.filter(id => shown.value.some(comic => comic.id === id))
  deleting.value = true
  try {
    const success = tab.value === 'recent' ? removeHistory(ids) : await removeCollected(ids)
    if (success) selectedIds.value = []
  }
  finally {
    deleting.value = false
  }
}
watch([savedPage, recentPage], () => {
  selectedIds.value = []
})
watch(() => collection.value?.total, (total) => {
  if (total !== undefined && savedPage.value > Math.max(1, Math.ceil(total / 21))) savedPage.value = Math.max(1, Math.ceil(total / 21))
})
useSeoMeta({ title: 'Library · MANDO' })
</script>

<template>
  <div
    class="page-container inner-page library-page"
    :class="{ 'is-editing': editing }"
  >
    <header class="page-heading">
      <div>
        <span class="page-kicker">MANDO</span>
        <h1>{{ t('Library') }}</h1>
      </div>
    </header>
    <div class="section-tabs library-tabs">
      <button
        :class="{ active: tab === 'recent' }"
        :aria-pressed="tab === 'recent'"
        :disabled="busy"
        @click="tab = 'recent'"
      >
        {{ t('Current Reads') }}<span>{{ recentTotal }}</span>
      </button>
      <button
        :class="{ active: tab === 'saved' }"
        :aria-pressed="tab === 'saved'"
        :disabled="busy"
        @click="tab = 'saved'"
      >
        {{ t('Saved') }}<span v-if="savedTotal !== undefined">{{ savedTotal }}</span>
      </button>
      <button
        class="library-edit"
        :aria-pressed="editing"
        :disabled="busy || (!editing && !shown.length)"
        @click="editing ? finishEditing() : editing = true"
      >
        {{ t(editing ? 'Done' : 'Edit') }}
      </button>
    </div>
    <div
      v-if="editing"
      class="library-edit-toolbar"
    >
      <button
        class="library-select-all"
        :disabled="busy || !shown.length"
        :aria-pressed="allSelected"
        @click="selectAll()"
      >
        <span
          class="library-all-check"
          aria-hidden="true"
        ><AppIcon
          v-if="allSelected"
          name="Check"
          :size="12"
        /></span>
        {{ t(allSelected ? 'Deselect all' : 'Select all') }}
      </button>
      <button
        class="library-delete"
        :disabled="busy || !selectedIds.length"
        :aria-busy="deleting"
        @click="deleteSelected()"
      >
        <AppIcon
          name="Trash2"
          :size="15"
        />
        <span>{{ t(tab === 'recent' ? 'Delete history' : 'Remove saved') }}</span>
        <span class="library-selection-count">{{ selectedIds.length }}</span>
      </button>
    </div>
    <p
      v-if="editError"
      class="library-edit-error"
      role="alert"
    >
      {{ t(editError) }}
    </p>
    <ApiState
      v-if="status === 'pending' && !shown.length && !editing"
      pending
    />
    <div
      v-else-if="error && !shown.length"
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
    <div
      v-else-if="tab === 'saved' && !loggedIn && !repo.isMock"
      class="empty-state"
    >
      <button
        class="button primary"
        @click="openSheet('login')"
      >
        {{ t('Sign in') }}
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
          class="library-item"
          :class="{ 'is-selected': editing && selectedIds.includes(comic.id) }"
        >
          <div :inert="editing">
            <ComicCard :comic="comic" />
            <NuxtLink
              v-if="tab === 'recent' && !editing"
              :to="resumeRoute(comic.id, resumeChapter(comic, history[comic.id]))"
              class="reading-resume"
            >{{ t('Continue · Ch.') }} {{ resumeChapter(comic, history[comic.id])
            }}<AppIcon
              name="ArrowRight"
              :size="13"
            /></NuxtLink>
          </div>
          <button
            v-if="editing"
            class="library-select"
            role="checkbox"
            :aria-checked="selectedIds.includes(comic.id)"
            :aria-label="comic.title"
            :disabled="busy"
            @click="toggleSelection(comic.id)"
          >
            <span class="library-check"><AppIcon
              v-if="selectedIds.includes(comic.id)"
              name="Check"
              :size="13"
            /></span>
          </button>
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
        <ApiState pending />
      </template>
    </ClientOnly>
    <p
      v-if="tab === 'recent' && recentData.unavailable"
      class="account-local-note"
    >
      {{ t('Some previously read comics are unavailable.') }}
      <button @click="refreshRecent()">
        {{ t('Try again') }}
      </button>
    </p>
    <ApiPagination
      v-if="tab === 'saved'"
      :page="savedPage"
      :total="savedTotal ?? 0"
      :pending="status === 'pending' || busy"
      @change="savedPage = $event"
    />
    <ApiPagination
      v-else
      :page="recentPage"
      :total="recentTotal"
      :pending="status === 'pending' || busy"
      @change="recentPage = $event"
    />
  </div>
</template>

<style scoped>
.library-tabs { align-items: center; gap: clamp(12px, 5vw, 26px); }
.library-tabs .library-edit { margin-left: auto; color: var(--orange); flex-shrink: 0; padding: 7px 10px; border-radius: 8px; font-size: 12px; font-weight: 500; }
.library-edit[aria-pressed='true'] { background: var(--accent-soft); }
.library-tabs .library-edit::after { display: none; }
.is-editing .library-tabs { margin-bottom: 8px; }
.library-edit-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; position: sticky; top: 0; z-index: 5; padding: 10px 0 14px; margin-bottom: 6px; background: var(--paper); }
.library-select-all { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 6px 0; font-size: 11px; color: var(--muted); text-align: left; }
.library-all-check { display: grid; place-items: center; width: 18px; height: 18px; flex-shrink: 0; border: 1px solid var(--muted); border-radius: 6px; }
.library-select-all[aria-pressed='true'] .library-all-check { color: var(--accent-ink); background: var(--orange); border-color: var(--orange); }
.library-delete { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 8px 11px; border-radius: 10px; background: var(--accent-soft); color: var(--orange); font-size: 11px; font-weight: 500; text-align: left; }
.library-delete > svg { flex-shrink: 0; }
.library-selection-count { display: grid; place-items: center; min-width: 21px; height: 21px; padding: 0 5px; border-radius: 6px; background: var(--orange); color: var(--accent-ink); font-size: 10px; font-variant-numeric: tabular-nums; }
.library-edit-error { color: var(--orange); font-size: 12px; margin-bottom: 16px; }
.library-item { position: relative; min-width: 0; border-radius: 12px; }
.library-select { position: absolute; inset: 0; width: 100%; border-radius: 12px; }
.library-select::before { content: ''; position: absolute; inset: 0 0 auto; aspect-ratio: .69; border: 2px solid transparent; border-radius: 12px; transition: border-color .16s, background-color .16s; }
.is-selected .library-select::before { border-color: var(--orange); background: #ff835c08; }
.library-select:focus-visible { outline: none; }
.library-select:focus-visible::before { outline: 2px solid var(--orange); outline-offset: 3px; }
.library-check { position: absolute; top: 8px; right: 8px; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; border: 1.5px solid #ffffffd9; background: #17191cb3; color: var(--accent-ink); box-shadow: 0 1px 5px #0003; transition: background-color .16s, border-color .16s; }
.library-select[aria-checked='true'] .library-check { background: var(--orange); border-color: var(--orange); }
button:disabled { opacity: .45; cursor: default; }
@media (prefers-reduced-motion: reduce) {
  .library-select::before, .library-check { transition: none; }
}
</style>
