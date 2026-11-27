<script setup lang="ts">
const props = defineProps<{ contentId: string }>()
const { t } = useLocale()
const handleHeight = 40
const metrics = shallowRef({ scrollTop: 0, maxScroll: 0, trackTop: 0, travel: 0 })
const dragging = ref(false)
const progress = computed(() => metrics.value.maxScroll > 0 ? metrics.value.scrollTop / metrics.value.maxScroll : 0)
const handleY = computed(() => metrics.value.trackTop + progress.value * metrics.value.travel)
let content: HTMLElement | null = null
let observer: ResizeObserver | undefined
let frame = 0
let geometryDirty = true
let pendingY: number | undefined
let drag: { pointerId: number, offset: number } | undefined

function measure() {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  const toolbarBottom = content?.querySelector('.reader-toolbar')?.getBoundingClientRect().bottom || 0
  const footerTop = content?.querySelector('.reader-chapter-nav')?.getBoundingClientRect().top ?? window.innerHeight
  const trackTop = Math.max(12, toolbarBottom + 12)
  metrics.value = {
    maxScroll,
    scrollTop: Math.max(0, Math.min(maxScroll, window.scrollY)),
    trackTop,
    travel: Math.max(0, footerTop - 12 - trackTop - handleHeight),
  }
}
function update() {
  if (geometryDirty) {
    measure()
    geometryDirty = false
  }
  const { trackTop, travel, maxScroll } = metrics.value
  let scrollTop = Math.min(maxScroll, Math.max(0, window.scrollY))
  if (drag && pendingY !== undefined && travel > 0) {
    const ratio = Math.max(0, Math.min(1, (pendingY - drag.offset - trackTop) / travel))
    scrollTop = ratio * maxScroll
    window.scrollTo({ top: scrollTop, behavior: 'instant' })
  }
  pendingY = undefined
  if (metrics.value.scrollTop !== scrollTop) metrics.value = { ...metrics.value, scrollTop }
}
function queueUpdate() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    update()
  })
}
function queueMeasure() {
  geometryDirty = true
  queueUpdate()
}
function startDrag(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  const element = event.currentTarget as HTMLElement
  measure()
  drag = { pointerId: event.pointerId, offset: event.clientY - element.getBoundingClientRect().top }
  dragging.value = true
  element.setPointerCapture(event.pointerId)
  event.preventDefault()
}
function moveDrag(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) return
  pendingY = event.clientY
  queueUpdate()
}
function endDrag(event: PointerEvent) {
  if (drag?.pointerId !== event.pointerId) return
  if (pendingY !== undefined) update()
  drag = undefined
  dragging.value = false
  const element = event.currentTarget as HTMLElement
  if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId)
}
function keyScroll(event: KeyboardEvent) {
  measure()
  const { scrollTop, maxScroll } = metrics.value
  const targets: Record<string, number> = {
    ArrowUp: scrollTop - 80,
    ArrowDown: scrollTop + 80,
    PageUp: scrollTop - window.innerHeight * 0.85,
    PageDown: scrollTop + window.innerHeight * 0.85,
    Home: 0,
    End: maxScroll,
  }
  const target = targets[event.key]
  if (target === undefined) return
  event.preventDefault()
  window.scrollTo({ top: Math.max(0, Math.min(maxScroll, target)), behavior: 'instant' })
  measure()
}
onMounted(() => {
  content = document.getElementById(props.contentId)
  measure()
  window.addEventListener('scroll', queueUpdate, { passive: true })
  window.addEventListener('resize', queueMeasure)
  content?.addEventListener('load', queueMeasure, true)
  if (typeof ResizeObserver !== 'undefined' && content) {
    observer = new ResizeObserver(queueMeasure)
    observer.observe(content)
    for (const bar of content.querySelectorAll('.reader-toolbar, .reader-chapter-nav')) observer.observe(bar)
  }
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  window.removeEventListener('scroll', queueUpdate)
  window.removeEventListener('resize', queueMeasure)
  content?.removeEventListener('load', queueMeasure, true)
})
</script>

<template>
  <div
    v-if="metrics.maxScroll > 0 && metrics.travel > 0"
    class="reader-scroll-handle"
    :class="{ 'is-dragging': dragging }"
    :style="{ transform: `translateY(${handleY}px)`, height: `${handleHeight}px` }"
    role="scrollbar"
    tabindex="0"
    aria-orientation="vertical"
    :aria-controls="contentId"
    :aria-label="t('Drag to scroll')"
    :aria-valuemin="0"
    :aria-valuemax="100"
    :aria-valuenow="Math.round(progress * 100)"
    :title="t('Drag to scroll')"
    @pointerdown="startDrag"
    @pointermove="moveDrag"
    @pointerup="endDrag"
    @pointercancel="endDrag"
    @lostpointercapture="endDrag"
    @keydown="keyScroll"
  >
    <AppIcon
      name="ChevronUp"
      :size="12"
    />
    <AppIcon
      name="ChevronDown"
      :size="12"
    />
  </div>
</template>
