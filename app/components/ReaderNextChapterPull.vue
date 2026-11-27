<script setup lang="ts">
import { createChapterPull, type ChapterPullPoint } from '~/utils/chapterPull'
import type { ChapterNavigationResult } from '~/utils/chapterNavigation'

const props = defineProps<{ contentId: string, nextTo: string, enabled: boolean, sheetOpen: boolean, openNext: () => Promise<ChapterNavigationResult> }>()
const emit = defineEmits<{ pulling: [] }>()
const { t } = useLocale()
const gesture = createChapterPull()
const progress = ref(0)
const visible = ref(false)
const resetting = ref(false)
const navigating = ref(false)
const failed = ref(false)
const message = computed(() => failed.value
  ? 'Unable to open next chapter. Pull up to try again.'
  : navigating.value
    ? 'Opening next chapter…'
    : progress.value >= 1 ? 'Release to read the next chapter' : 'Pull up to read the next chapter')
let content: HTMLElement | null = null
let contact: { type: 'touch' | 'pointer', id: number, startY: number } | undefined
let resetTimer: ReturnType<typeof setTimeout> | undefined
let disposed = false
const excluded = 'a, button, input, select, textarea, [role="button"], [role="scrollbar"], .reader-toolbar, .reader-chapter-nav'

function atBottom() {
  if (!props.enabled || !props.nextTo || navigating.value || !content) return false
  // Lazy images must finish loading before their current height can identify the chapter end.
  if (Array.from(content.querySelectorAll<HTMLImageElement>('.reader-page')).some(image => !image.complete || !image.naturalWidth)) return false
  return document.documentElement.scrollHeight - window.innerHeight - window.scrollY <= 8
}
function rollback() {
  gesture.cancel()
  contact = undefined
  clearTimeout(resetTimer)
  progress.value = 0
  resetting.value = true
  resetTimer = setTimeout(() => {
    visible.value = false
    resetting.value = false
  }, 180)
}
function start(point: ChapterPullPoint, target: EventTarget | null, type: 'touch' | 'pointer', id: number) {
  if (navigating.value) return
  if (contact) {
    rollback()
    return
  }
  const allowed = target instanceof Element && !target.closest(excluded) && atBottom()
  if (!gesture.start(point, allowed)) return
  clearTimeout(resetTimer)
  contact = { type, id, startY: point.y }
  progress.value = 0
  visible.value = false
  resetting.value = false
  failed.value = false
}
function move(point: ChapterPullPoint, event: Event) {
  if (!contact) return
  progress.value = gesture.move(point, atBottom())
  if (!gesture.active) {
    rollback()
    return
  }
  if (progress.value > 0) {
    visible.value = true
    emit('pulling')
  }
  if ((visible.value || point.y < contact.startY) && event.cancelable) event.preventDefault()
}
async function release(point: ChapterPullPoint) {
  contact = undefined
  if (!gesture.release(point, atBottom())) {
    rollback()
    return
  }
  clearTimeout(resetTimer)
  progress.value = 1
  visible.value = true
  navigating.value = true
  emit('pulling')
  try {
    const result = await props.openNext()
    if (!disposed && !props.sheetOpen) failed.value = result === 'failed'
  }
  catch {
    if (!disposed && !props.sheetOpen) failed.value = true
  }
  finally {
    if (!disposed) {
      navigating.value = false
      rollback()
    }
  }
}
function touchStart(event: TouchEvent) {
  if (event.touches.length !== 1) {
    rollback()
    return
  }
  const touch = event.touches[0]!
  start({ x: touch.clientX, y: touch.clientY }, event.target, 'touch', touch.identifier)
}
function touchMove(event: TouchEvent) {
  if (contact?.type !== 'touch') return
  if (event.touches.length !== 1) {
    rollback()
    return
  }
  const touch = event.touches[0]!
  if (touch.identifier === contact.id) move({ x: touch.clientX, y: touch.clientY }, event)
}
function touchEnd(event: TouchEvent) {
  if (contact?.type !== 'touch') return
  const touch = Array.from(event.changedTouches).find(item => item.identifier === contact?.id)
  if (touch) void release({ x: touch.clientX, y: touch.clientY })
}
function pointerStart(event: PointerEvent) {
  // Touch Events retain the gesture when the browser takes over native scrolling.
  if (event.pointerType === 'touch') return
  if (!event.isPrimary || event.button !== 0) {
    rollback()
    return
  }
  start({ x: event.clientX, y: event.clientY }, event.target, 'pointer', event.pointerId)
}
function pointerMove(event: PointerEvent) {
  if (contact?.type === 'pointer' && contact.id === event.pointerId) move({ x: event.clientX, y: event.clientY }, event)
}
function pointerEnd(event: PointerEvent) {
  if (contact?.type === 'pointer' && contact.id === event.pointerId) void release({ x: event.clientX, y: event.clientY })
}
function pointerCancel(event: PointerEvent) {
  if (contact?.type === 'pointer' && contact.id === event.pointerId) rollback()
}
function preventImageDrag(event: DragEvent) {
  if (gesture.active) event.preventDefault()
}
function scrollChanged() {
  if (contact && !atBottom()) rollback()
}
watch([() => props.enabled, () => props.nextTo], rollback)
watch(() => props.sheetOpen, (open) => {
  if (!open) return
  failed.value = false
  visible.value = false
  rollback()
})
onMounted(() => {
  content = document.getElementById(props.contentId)
  content?.addEventListener('touchstart', touchStart, { passive: true })
  content?.addEventListener('touchmove', touchMove, { passive: false })
  content?.addEventListener('touchend', touchEnd, { passive: true })
  content?.addEventListener('touchcancel', rollback, { passive: true })
  content?.addEventListener('pointerdown', pointerStart)
  content?.addEventListener('dragstart', preventImageDrag)
  content?.addEventListener('contextmenu', rollback)
  window.addEventListener('pointermove', pointerMove)
  window.addEventListener('pointerup', pointerEnd)
  window.addEventListener('pointercancel', pointerCancel)
  window.addEventListener('scroll', scrollChanged, { passive: true })
  window.addEventListener('blur', rollback)
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(resetTimer)
  gesture.cancel()
  content?.removeEventListener('touchstart', touchStart)
  content?.removeEventListener('touchmove', touchMove)
  content?.removeEventListener('touchend', touchEnd)
  content?.removeEventListener('touchcancel', rollback)
  content?.removeEventListener('pointerdown', pointerStart)
  content?.removeEventListener('dragstart', preventImageDrag)
  content?.removeEventListener('contextmenu', rollback)
  window.removeEventListener('pointermove', pointerMove)
  window.removeEventListener('pointerup', pointerEnd)
  window.removeEventListener('pointercancel', pointerCancel)
  window.removeEventListener('scroll', scrollChanged)
  window.removeEventListener('blur', rollback)
})
</script>

<template>
  <div
    class="reader-pull-next"
    :class="{ 'is-visible': visible || failed, 'is-resetting': resetting, 'is-ready': progress >= 1 }"
    :aria-hidden="!visible && !failed"
  >
    <span
      class="reader-pull-label"
      role="status"
    >{{ t(message) }}</span>
    <div
      class="reader-pull-progress"
      role="progressbar"
      :aria-label="t('Pull up to read the next chapter')"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="Math.round(progress * 100)"
    >
      <svg
        viewBox="0 0 48 48"
        aria-hidden="true"
      >
        <circle
          class="reader-pull-track"
          cx="24"
          cy="24"
          r="19"
        />
        <circle
          class="reader-pull-fill"
          cx="24"
          cy="24"
          r="19"
          pathLength="100"
          stroke-dasharray="100"
          :stroke-dashoffset="100 - progress * 100"
        />
        <path
          class="reader-pull-arrow"
          d="M24 15v18m-7-7 7 7 7-7"
        />
      </svg>
    </div>
  </div>
</template>
