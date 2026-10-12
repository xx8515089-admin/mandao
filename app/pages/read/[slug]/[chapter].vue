<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { validChapter } from '~/utils/catalog'
import { contentError } from '~/utils/contentError'
import { apiCode, apiMessage, apiId } from '~/utils/api'
import { createReadingTap } from '~/utils/readingTap'
import type { PurchaseQuote } from '~/types/backend'

const { t, locale } = useLocale()
const { revision, loggedIn, balance } = useAccount()
const api = useApi()
definePageMeta({ key: route => route.path })
const route = useRoute()
const readerId = useId()
const repo = useComicRepository()
const slug = computed(() => String(route.params.slug))
const { data: comic, error: comicError, refresh: refreshComic } = await useAsyncData(
  () => `reader-comic-${slug.value}`,
  () => repo.get(slug.value),
  { watch: [locale, revision] },
)
if (comicError.value || !comic.value)
  throw createError(contentError(comicError.value, 'this comic'))
const number = computed(() => validChapter(route.params.chapter, (comic.value?.chapters || 0)))
if (number.value === null) throw createError(contentError({ statusCode: 404 }, 'this chapter'))
const { data: access, error, refresh: refreshChapter, status } = await useAsyncData(
  () => `chapter-${slug.value}-${number.value}`,
  async () => {
    try {
      return { chapter: await repo.chapter(slug.value, number.value!, comic.value!), code: 0, message: '',
      }
    }
    catch (cause) {
      return { chapter: null, code: apiCode(cause) || -1, message: apiMessage(cause),
      }
    }
  },
  { watch: [locale, revision] },
)
const chapter = computed(() => access.value?.chapter)
const selectedChapter = computed(() => comic.value?.chapterList?.[(number.value || 1) - 1])
const quote = ref<PurchaseQuote | null>(null)
const purchasing = ref(false)
const purchaseMessage = ref('')
async function quoteChapter() {
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  if (!selectedChapter.value || purchasing.value) return
  purchasing.value = true
  purchaseMessage.value = ''
  try {
    quote.value = (await api<PurchaseQuote>('/api/comics/chapter/calculate', { query: { comicsId: slug.value, chapterIds: [selectedChapter.value.id] } })).data
  }
  catch (cause) { purchaseMessage.value = apiMessage(cause) }
  finally { purchasing.value = false }
}
async function buyChapter() {
  if (!quote.value || !selectedChapter.value || purchasing.value) return
  purchasing.value = true
  try {
    await api('/api/comics/chapter/buy', { method: 'POST', body: { chapterId: apiId(selectedChapter.value.id) } })
    quote.value = null
    await refreshComic()
    await refreshChapter()
    await balance()
  }
  catch (cause) {
    purchaseMessage.value = apiMessage(cause)
    if (apiCode(cause) === -102) openSheet('coins')
    if (apiCode(cause) === -401) openSheet('login')
  }
  finally { purchasing.value = false }
}
const { markRead } = useLibrary()
const recorded = ref(false)
function rememberChapter() {
  if (!recorded.value && number.value) {
    markRead(slug.value, number.value)
    recorded.value = true
  }
}
onMounted(() => {
  if (chapter.value?.demo) rememberChapter()
})
const { dark, wide } = useReaderPreferences()
const { openSheet, sheet } = useSheet()
const controlsVisible = ref(true)
const readingTap = createReadingTap()
const interactiveSelector = 'a, button, input, select, textarea, [role="button"]'
function readingPoint(event: PointerEvent) {
  return { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, scroll: window.scrollY }
}
function isReadingTarget(event: PointerEvent) {
  return event.target instanceof Element && !event.target.closest(interactiveSelector)
}
function startReadingTap(event: PointerEvent) {
  readingTap.cancel()
  if (event.isPrimary && event.button === 0 && !sheet.value && isReadingTarget(event)) {
    readingTap.start(readingPoint(event))
  }
}
function endReadingTap(event: PointerEvent) {
  if (readingTap.end(readingPoint(event)) && !sheet.value && isReadingTarget(event)) toggleControls()
}
function toggleControls() {
  if (!sheet.value) controlsVisible.value = !controlsVisible.value
}
watch([chapter, sheet], () => {
  readingTap.cancel()
  if (sheet.value || !chapter.value || (!chapter.value.demo && !chapter.value.pages.length)) controlsVisible.value = true
})
const { automaticUnlock } = useAccountPreferences()
let automaticAttempted = false
watch([access, automaticUnlock, loggedIn], async () => {
  if (!import.meta.client || automaticAttempted || !automaticUnlock.value || !loggedIn.value || access.value?.code !== -101) return
  automaticAttempted = true
  await quoteChapter()
  if (quote.value) await buyChapter()
}, { immediate: true })
useSeoMeta({ title: () => `${comic.value?.title} Ch. ${number.value} · MANDO` })
</script>

<template>
  <div
    v-if="comic && number"
    :id="readerId"
    class="reader"
    :class="{ 'reader-light': !dark, 'reader-wide': wide, 'reader-controls-hidden': !controlsVisible }"
  >
    <header
      class="reader-toolbar"
      :inert="!controlsVisible"
      :aria-hidden="!controlsVisible"
    >
      <ComicLink
        :comic="comic"
        class="reader-back"
        :aria-label="t('Back to comic')"
      >
        <AppIcon name="ArrowLeft" /><span>{{ comic.title }}</span>
      </ComicLink>
      <div class="reader-controls">
        <button
          class="icon-button"
          :aria-label="t('Chapters')"
          @click="openSheet('chapters')"
        >
          <AppIcon name="List" />
        </button>
      </div>
    </header>
    <ApiState
      :pending="status === 'pending'"
      :error="error"
      @retry="refreshChapter()"
    />
    <section
      v-if="!chapter && status !== 'pending'"
      class="empty-state"
    >
      <h2>{{ t(access?.code === -401 ? 'Sign in to read this chapter' : access?.code === -101 ? 'Unlock this chapter' : 'Chapter unavailable') }}</h2>
      <p>{{ access?.message }}</p>
      <button
        v-if="access?.code === -401"
        class="button primary"
        @click="openSheet('login')"
      >
        {{ t('Sign in') }}
      </button>
      <template v-else-if="access?.code === -101">
        <p v-if="quote">
          {{ quote.consume_icon_amount }} {{ t('Coins') }}
        </p>
        <button
          v-if="!quote"
          class="button primary"
          :disabled="purchasing"
          @click="quoteChapter"
        >
          {{ t('View unlock price') }}
        </button>
        <button
          v-else
          class="button primary"
          :disabled="purchasing"
          @click="buyChapter"
        >
          {{ t('Confirm unlock') }}
        </button>
        <button
          v-if="quote"
          class="button outline"
          :disabled="purchasing"
          @click="quote = null"
        >
          {{ t('Cancel') }}
        </button>
      </template>
      <button
        class="button outline"
        @click="refreshChapter()"
      >
        {{ t('Try again') }}
      </button>
      <p
        v-if="purchaseMessage"
        role="alert"
      >
        {{ purchaseMessage }}
      </p>
    </section>
    <template v-if="chapter">
      <h1 class="sr-only">
        {{ t(`Ch. ${number}`) }} · {{ t(chapter.title) }}
      </h1>
      <p
        v-if="chapter.demo"
        class="reader-demo-note"
      >
        {{ t('Reader preview. These are sample illustrations, not published comic chapters.') }}
      </p>
      <div
        class="reading-canvas"
        role="region"
        tabindex="0"
        :aria-label="t('Reading area. Press Enter or Space to show or hide controls.')"
        aria-keyshortcuts="Enter Space"
        @pointerdown="startReadingTap"
        @pointermove="readingTap.move(readingPoint($event))"
        @pointerup="endReadingTap"
        @pointercancel="readingTap.cancel"
        @pointerleave="readingTap.cancel"
        @wheel.passive="readingTap.cancel"
        @dragstart="readingTap.cancel"
        @contextmenu="readingTap.cancel"
        @keydown.enter.self.prevent="toggleControls"
        @keydown.space.self.prevent="toggleControls"
      >
        <template v-if="chapter.demo">
          <div class="sample-panel sample-opening">
            <ComicArt
              :cover="comic.cover"
              :title="comic.title"
              :url="comic.coverUrl"
            /><span
              class="sample-caption"
            >{{
              t(
                [
                  'On the day it all began,',
                  'Some encounters happen right on time.',
                  'What waits beyond the next page?',
                ][(number - 1) % 3],
              )
            }}<br>{{ t(number % 3 === 1 ? 'everything seemed ordinary.' : '') }}</span><span class="sample-chapter">{{ t('CHAPTER') }} {{ t(String(number).padStart(2, '0')) }}</span>
          </div>
          <div class="comic-demo-strip">
            <div class="comic-demo-frame">
              <ComicArt
                :cover="comic.cover"
                :title="t(`${comic.title} scene detail`)"
                :url="comic.coverUrl"
              /><span class="speech-bubble">{{ t('Wait…') }}<br>{{ t('What is that?') }}</span><span class="comic-sfx">{{ t('WHOOSH') }}</span>
            </div>
            <div class="comic-demo-frame">
              <ComicArt
                :cover="comic.cover"
                :title="t(`${comic.title} character detail`)"
                :url="comic.coverUrl"
              /><span class="speech-bubble">{{ t('Next，') }}<br>{{ t('the adventure continues!') }}</span>
            </div>
          </div>
        </template><template v-else>
          <ReaderPage
            v-for="(page, index) in chapter.pages"
            :key="`${number}-${index}-${page}`"
            :src="page"
            :alt="t(`Ch. ${number}，Ch. ${index + 1} page`)"
            :eager="index < 2"
            @loaded="rememberChapter"
          />
          <div
            v-if="!chapter.pages.length"
            class="empty-state"
          >
            <h2>{{ t('This chapter is not available yet') }}</h2>
            <p>{{ t('Return to the chapter list and try again later.') }}</p>
          </div>
        </template>
      </div>
      <div class="reader-end">
        <span>{{ t(`Ch. ${number}`) }}
          {{
            t(chapter.demo ? 'preview complete' : chapter.pages.length ? 'complete' : 'coming soon')
          }}
          —</span>
        <div
          v-if="number === comic.chapters"
          class="reader-pagination"
        >
          <NuxtLink
            to="/bookshelf"
            class="button primary"
          >{{
            t('All caught up · Library')
          }}</NuxtLink>
        </div>
      </div>
    </template>
    <ReaderNextChapterPull
      v-if="chapter && (chapter.demo || chapter.pages.length) && number < comic.chapters"
      :content-id="readerId"
      :next-to="`/read/${comic.id}/${number + 1}`"
      :enabled="!sheet && status !== 'pending'"
      @pulling="readingTap.cancel"
    />
    <ReaderScrollHandle
      v-if="chapter && (chapter.demo || chapter.pages.length)"
      :content-id="readerId"
      :inert="!controlsVisible"
      :aria-hidden="!controlsVisible"
    />
    <nav
      class="reader-chapter-nav"
      :inert="!controlsVisible"
      :aria-hidden="!controlsVisible"
      :aria-label="t('Chapter navigation')"
    >
      <NuxtLink
        v-if="number > 1"
        :to="`/read/${comic.id}/${number - 1}`"
        :aria-label="t('Previous chapter')"
      >
        <AppIcon name="ArrowLeft" />{{ t('Previous') }}
      </NuxtLink>
      <button
        v-else
        :aria-label="t('Previous chapter')"
        disabled
      >
        <AppIcon name="ArrowLeft" />{{ t('Previous') }}
      </button>
      <NuxtLink
        v-if="number < comic.chapters"
        :to="`/read/${comic.id}/${number + 1}`"
        :aria-label="t('Next chapter')"
      >
        {{ t('Next') }}<AppIcon name="ArrowRight" />
      </NuxtLink>
      <button
        v-else
        :aria-label="t('Next chapter')"
        disabled
      >
        {{ t('Next') }}<AppIcon name="ArrowRight" />
      </button>
    </nav>
  </div>
</template>
