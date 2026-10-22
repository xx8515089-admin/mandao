<script setup lang="ts">
import type { Comic } from '~/types/comic'
import { useComicRepository } from '~/services/comics'
import { apiCode, apiMessage } from '~/utils/api'
import { createEndScrollGesture } from '~/utils/endScrollGesture'

const props = defineProps<{ comic: Comic, active: boolean, readTo?: string }>()
const repo = useComicRepository()
const { t } = useLocale()
const { openSheet, sheet } = useSheet()
const { context } = useComicPreview()
const first = computed(() => props.comic.chapterList?.[0])
const key = computed(() => `first-chapter-preview-${context.value}-${props.comic.id}-${first.value?.id || ''}`)
const { data, error, status, refresh } = useAsyncData(
  key,
  async () => {
    const requestKey = key.value
    try {
      return { key: requestKey, chapter: await repo.chapter(props.comic.id, 1, props.comic), code: 0, message: '' }
    }
    catch (cause) {
      return { key: requestKey, chapter: null, code: apiCode(cause) || -1, message: apiMessage(cause) }
    }
  },
  { server: false, lazy: true, immediate: false },
)
watch([() => props.active, key], ([active]) => {
  if (import.meta.client && active && first.value && data.value?.key !== key.value) refresh({ dedupe: 'defer' })
}, { immediate: true })
const result = computed(() => data.value?.key === key.value ? data.value : undefined)
const chapter = computed(() => result.value?.chapter)
const pending = computed(() => status.value === 'pending' || status.value === 'idle')
const failure = computed(() => error.value || (result.value?.code ? new Error(result.value.message) : undefined))
const accessCode = computed(() => result.value?.code)
const endMarker = useTemplateRef<HTMLDivElement>('endMarker')
const loadedPages = shallowRef(new Set<number>())
const navigating = ref(false)
const navigationError = shallowRef<unknown>()
const gesture = createEndScrollGesture()
let touchId: number | undefined
watch(chapter, () => {
  loadedPages.value = new Set()
}, { flush: 'sync' })
watch([() => props.active, key, sheet], () => {
  gesture.reset()
  touchId = undefined
}, { flush: 'sync' })
function pageLoaded(index: number) {
  loadedPages.value = new Set([...loadedPages.value, index])
}
function atPreviewEnd() {
  if (!props.active || !props.readTo || sheet.value || navigating.value || pending.value || failure.value
    || !chapter.value?.pages.length || loadedPages.value.size !== chapter.value.pages.length || !endMarker.value) return false
  const end = endMarker.value.getBoundingClientRect()
  const footer = endMarker.value.closest('.detail-page')?.querySelector('.detail-reading-bar')
  const bottom = Math.min(window.innerHeight, footer?.getBoundingClientRect().top ?? window.innerHeight)
  return end.top <= bottom + 8 && end.bottom > 0
}
async function enterReader() {
  if (!props.readTo || navigating.value) return
  navigating.value = true
  navigationError.value = undefined
  try {
    await navigateTo(props.readTo)
  }
  catch (error) {
    navigationError.value = error
  }
  finally {
    navigating.value = false
    gesture.reset()
  }
}
function touchStart(event: TouchEvent) {
  const touch = event.touches.length === 1 ? event.touches[0] : undefined
  touchId = touch?.identifier
  if (touch) gesture.touchStart(touch.clientX, touch.clientY, atPreviewEnd())
  else gesture.cancelTouch()
}
function touchEnd(event: TouchEvent) {
  const touch = Array.from(event.changedTouches).find(item => item.identifier === touchId)
  touchId = undefined
  if (touch && gesture.touchEnd(touch.clientX, touch.clientY, atPreviewEnd())) void enterReader()
}
function wheel(event: WheelEvent) {
  if (event.ctrlKey) return
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
  if (gesture.wheel(event.deltaX * scale, event.deltaY * scale, atPreviewEnd(), event.timeStamp)) void enterReader()
}
</script>

<template>
  <section
    v-show="active"
    class="detail-preview"
    @touchstart.passive="touchStart"
    @touchend.passive="touchEnd"
    @touchcancel.passive="gesture.cancelTouch()"
    @wheel.passive="wheel"
  >
    <p
      v-if="!first"
      class="empty-state"
    >
      {{ t('Chapters coming soon') }}
    </p>
    <template v-else>
      <ApiState
        inline
        :pending="pending"
        :error="failure"
        @retry="refresh()"
      />
      <div
        v-if="!pending && failure && (accessCode === -401 || accessCode === -101)"
        class="preview-access"
      >
        <button
          v-if="accessCode === -401"
          class="button primary"
          @click="openSheet('login', { chapter: 1 })"
        >
          {{ t('Sign in') }}
        </button>
        <NuxtLink
          v-else
          :to="`/read/${comic.id}/1`"
          class="button primary"
        >{{ t('Start reading') }}</NuxtLink>
      </div>
      <template v-if="chapter && !pending && !failure">
        <template v-if="chapter.demo">
          <ComicArt
            :cover="comic.cover"
            :url="comic.coverUrl"
            :title="comic.title"
          />
          <p>{{ t('Reader preview. These are sample illustrations, not published comic chapters.') }}</p>
        </template>
        <div
          v-else-if="chapter.pages.length"
          class="chapter-preview-pages"
        >
          <ReaderPage
            v-for="(page, index) in chapter.pages"
            :key="`${chapter.id}-${index}-${page}`"
            :src="page"
            :alt="`${first.title || `${t('Ch.')} ${first.number}`} · ${t('Page')} ${index + 1}`"
            :eager="index < 2"
            @loaded="pageLoaded(index)"
          />
        </div>
        <p
          v-else
          class="empty-state"
        >
          {{ t('Chapters coming soon') }}
        </p>
        <div
          v-if="chapter.pages.length && readTo"
          ref="endMarker"
          class="preview-reader-hint"
          role="status"
        >
          <AppIcon
            name="ChevronDown"
            :size="16"
          />
          <span>{{ t(navigating ? 'Opening reader…' : 'Swipe up to read') }}</span>
        </div>
        <ApiState
          :error="navigationError"
          @retry="enterReader"
        />
      </template>
    </template>
  </section>
</template>
