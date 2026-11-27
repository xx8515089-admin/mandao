<script setup lang="ts">
import { useComicRepository } from '~/services/comics'
import { validChapter } from '~/utils/catalog'
import { contentError } from '~/utils/contentError'
import { ApiError, apiCode, apiMessage } from '~/utils/api'
import type { PaymentChapter } from '~/utils/paymentContinuation'
import { createReadingTap } from '~/utils/readingTap'
import { readingHistoryComic } from '~/utils/library'
import { loadReadingChapter } from '~/utils/readerChapter'

const { t } = useLocale()
const { loggedIn, balance, isMember, revision } = useAccount()
const { automaticUnlock } = useAccountPreferences()
const { confirmationRequired } = useSessionBinding()
const { consumeChapter, prepareChapter } = usePayment()
const { purchase, hasConfirmedPurchase } = useChapterPurchase()
definePageMeta({
  key: (route) => {
    const { $entry, $nsfwEnabled } = useNuxtApp()
    return JSON.stringify([route.path, $entry.effectiveChannel.value, $nsfwEnabled.value === true])
  },
})
const route = useRoute()
const readerId = useId()
const repo = useComicRepository()
const slug = computed(() => String(route.params.slug))
const { history } = useLibrary()
const saved = history.value[slug.value]
const { data: detail, error: comicError, ensure: ensureComic, context } = useReaderComic(slug.value)
const initialContext = context.value
const comic = computed(() => detail.value || readingHistoryComic(slug.value, saved || { chapter: 1, updatedAt: '' }))
const number = computed(() => validChapter(route.params.chapter, Number.MAX_SAFE_INTEGER))
if (number.value === null) throw createError(contentError({ statusCode: 404 }, 'this chapter'))
const chapterKey = computed(() => `chapter-${context.value}-${slug.value}-${number.value}`)
const chapterRequest = useAsyncData(
  chapterKey,
  async () => {
    const key = chapterKey.value
    const position = number.value!
    try {
      const resumed = consumeChapter(slug.value, position)
      if (resumed) {
        await ensureComic()
        // A verified payment may grant membership access, not chapter ownership.
        return { key, chapter: resumed, code: 0, message: '' }
      }
      const savedId = context.value === initialContext && saved?.chapter === position ? saved.position?.chapterId : undefined
      return { key, chapter: await loadReadingChapter(position, savedId, ensureComic, async (id, position) => {
        const listed = detail.value?.chapterList?.find(item => item.id === id)
        // The directory already identifies a paid chapter. With auto unlock,
        // buy first instead of requesting images just to receive a payment gate.
        if (loggedIn.value && !isMember.value && automaticUnlock.value && listed && !listed.readable && listed.coins > 0 && !hasConfirmedPurchase(id)) {
          throw new ApiError('Unlock this chapter', -101)
        }
        return repo.chapterById(id, position)
      }, detail.value), code: 0, message: '',
      }
    }
    catch (cause) {
      return { key, chapter: null, code: apiCode(cause) || -1, message: apiMessage(cause),
      }
    }
  },
  { lazy: true },
)
const { data: chapterData, error, refresh: refreshChapter, status } = chapterRequest
// The previous account's chapter can remain in async data while the new key loads.
const access = computed(() => chapterData.value?.key === chapterKey.value ? chapterData.value : undefined)
// Client navigation renders immediately. SSR still includes the initial pages.
if (import.meta.server) {
  await chapterRequest
  if (comicError.value || !detail.value) throw createError(contentError(comicError.value, 'this comic'))
  if (!validChapter(number.value, detail.value.chapters)) throw createError(contentError({ statusCode: 404 }, 'this chapter'))
}
const chapter = computed(() => access.value?.chapter)
const selectedChapter = computed(() => comic.value?.chapterList?.[(number.value || 1) - 1])
const purchaseConfirmed = computed(() => hasConfirmedPurchase(selectedChapter.value?.id ?? ''))
const canUnlockChapter = computed(() => access.value?.code === -101 && !isMember.value && !purchaseConfirmed.value)
const purchasing = ref(false)
const purchaseMessage = ref('')
let purchaseActive = true
onBeforeUnmount(() => {
  purchaseActive = false
})
async function buyChapter() {
  if (!loggedIn.value || isMember.value || purchasing.value) return
  confirmationRequired.value = false
  const origin = route.fullPath
  const account = revision.value
  const current = (cause?: unknown) => purchaseActive && route.fullPath === origin
    && (revision.value === account || (apiCode(cause) === -401 && !loggedIn.value))
  let target: PaymentChapter | undefined
  purchasing.value = true
  purchaseMessage.value = ''
  try {
    await ensureComic()
    if (!current() || !selectedChapter.value) return
    const selected = selectedChapter.value
    target = { comicId: slug.value, chapterId: selected.id, position: number.value! }
    if (isMember.value || selected.readable || selected.coins === 0 || hasConfirmedPurchase(selected.id)) {
      await refreshChapter()
      return
    }
    // The purchase endpoint is authoritative, including when the cached balance is zero.
    const result = await purchase(target)
    if (!current()) return
    if (result.individuallyPurchased) selected.readable = true
    if (result.chapter) prepareChapter(target, result.chapter)
    await refreshChapter()
  }
  catch (cause) {
    if (!current(cause)) return
    purchaseMessage.value = apiMessage(cause)
    if (apiCode(cause) === -102 && target) {
      void balance().catch(() => {})
      await openSheet('premium', { showRechargeTabs: false, resumeChapter: target })
    }
    if (apiCode(cause) === -401) openSheet('login', { chapter: number.value! })
  }
  finally { purchasing.value = false }
}
const { restoreThrough, imageLoaded } = useReaderPosition(readerId, slug.value, number.value!, () => chapter.value, () => comic.value)
const { dark, wide } = useReaderPreferences()
const { openSheet, sheet } = useSheet()
const { onChapterClick, openChapter, openingChapter, chapterNavigationError } = useChapterNavigation(() => comic.value, ensureComic)
const controlsVisible = ref(true)
const readingTap = createReadingTap()
let readingScrollActive = false
let readingScrollOrigin = 0
function armReadingScroll() {
  if (!readingScrollActive && !sheet.value) {
    readingScrollOrigin = window.scrollY
    readingScrollActive = true
  }
}
function onReadingWheel() {
  readingTap.cancel()
  armReadingScroll()
}
function onReadingKey(event: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) armReadingScroll()
}
function hideControlsOnScroll() {
  if (!readingScrollActive || sheet.value || !chapter.value || (!chapter.value.demo && !chapter.value.pages.length)) return
  const position = Math.max(0, window.scrollY)
  if (position < readingScrollOrigin) readingScrollOrigin = position
  if (position - readingScrollOrigin < 24) return
  controlsVisible.value = false
  readingScrollActive = false
  readingTap.cancel()
}
onMounted(() => window.addEventListener('scroll', hideControlsOnScroll, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', hideControlsOnScroll))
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
    armReadingScroll()
    readingTap.start(readingPoint(event))
  }
}
function endReadingTap(event: PointerEvent) {
  if (readingTap.end(readingPoint(event)) && !sheet.value && isReadingTarget(event)) toggleControls()
}
function toggleControls() {
  readingScrollActive = false
  if (!sheet.value) controlsVisible.value = !controlsVisible.value
}
watch([chapter, sheet], () => {
  readingScrollActive = false
  readingTap.cancel()
  if (sheet.value || !chapter.value || (!chapter.value.demo && !chapter.value.pages.length)) controlsVisible.value = true
})
let automaticAttemptedKey: string | undefined
watch([access, automaticUnlock, loggedIn, isMember], async () => {
  if (!automaticUnlock.value) automaticAttemptedKey = undefined
  if (!import.meta.client || confirmationRequired.value || !canUnlockChapter.value || sheet.value
    || automaticAttemptedKey === chapterKey.value || !automaticUnlock.value || !loggedIn.value) return
  automaticAttemptedKey = chapterKey.value
  await buyChapter()
}, { immediate: true })
watch([access, canUnlockChapter, automaticUnlock, confirmationRequired, loggedIn], () => {
  if (import.meta.client && canUnlockChapter.value && !sheet.value
    && (!automaticUnlock.value || confirmationRequired.value || !loggedIn.value)) {
    void openSheet('unlock', { chapter: number.value! })
  }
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
    <ChapterNavigationFeedback
      :pending="openingChapter"
      :error="chapterNavigationError"
      @dismiss="chapterNavigationError = ''"
    />
    <ApiState
      :pending="status === 'pending' || status === 'idle' || purchasing"
      :overlay="purchasing"
      :error="error"
      @retry="refreshChapter()"
    />
    <section
      v-if="!chapter && status !== 'pending' && status !== 'idle' && !purchasing"
      class="empty-state"
    >
      <h2>{{ t(access?.code === -401 ? 'Sign in to read this chapter' : canUnlockChapter ? 'Unlock this chapter' : 'Chapter unavailable') }}</h2>
      <p>{{ access?.code === -101 && purchaseConfirmed ? t('Your chapter purchase is being confirmed. Please try again shortly.') : access?.message }}</p>
      <button
        v-if="access?.code === -401"
        class="button primary"
        @click="openSheet('login', { chapter: number! })"
      >
        {{ t('Sign in') }}
      </button>
      <template v-else-if="canUnlockChapter">
        <button
          class="button primary"
          :disabled="purchasing"
          @click="automaticUnlock ? buyChapter() : openSheet('unlock', { chapter: number! })"
        >
          {{ t('Unlock and read') }}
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
        @wheel.passive="onReadingWheel"
        @dragstart="readingTap.cancel"
        @contextmenu="readingTap.cancel"
        @keydown.self="onReadingKey"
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
            :data-reader-page="index"
            :alt="t(`Ch. ${number}，Ch. ${index + 1} page`)"
            :eager="index < 2 || index <= restoreThrough"
            @loaded="imageLoaded"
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
      </div>
    </template>
    <ReaderNextChapterPull
      v-if="chapter && (chapter.demo || chapter.pages.length) && number < comic.chapters"
      :content-id="readerId"
      :next-to="`/read/${comic.id}/${number + 1}`"
      :open-next="() => openChapter(number! + 1)"
      :enabled="!sheet && status !== 'pending' && !openingChapter"
      :sheet-open="!!sheet"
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
        @click.capture="onChapterClick($event, number - 1)"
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
        @click.capture="onChapterClick($event, number + 1)"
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
