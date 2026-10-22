<script setup lang="ts">
import type { Comic } from '~/types/comic'

const props = defineProps<{ comics: readonly Comic[] }>()
const { t } = useLocale()
const { sheet } = useSheet()
const container = ref<HTMLElement>()
const current = ref(0)
const hero = computed(() => props.comics[current.value])
const ready = ref(false)
const paused = ref(false)
const hovering = ref(false)
const focused = ref(false)
const visible = ref(true)
const inView = ref(true)
const active = ref(true)
const canAdvance = computed(
  () =>
    ready.value
    && active.value
    && props.comics.length > 1
    && !paused.value
    && !hovering.value
    && !focused.value
    && visible.value
    && inView.value
    && !sheet.value,
)
let timer: ReturnType<typeof setTimeout> | undefined
let observer: IntersectionObserver | undefined
let motionPreference: MediaQueryList | undefined

function clearTimer() {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
}
function schedule() {
  clearTimer()
  if (!canAdvance.value) return
  timer = setTimeout(() => select(current.value + 1), 2500)
}
function select(index: number) {
  const count = props.comics.length
  current.value = count ? ((index % count) + count) % count : 0
  schedule()
}
function togglePlayback() {
  paused.value = !paused.value
  // Explicit play also works when the control holds keyboard focus.
  if (!paused.value) focused.value = false
}
function focusIn(event: FocusEvent) {
  // A touch tap on a dot resets the timer without leaving autoplay paused.
  if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) focused.value = true
}
function focusOut(event: FocusEvent) {
  if (!container.value?.contains(event.relatedTarget as Node | null)) focused.value = false
}
function visibilityChanged() {
  visible.value = document.visibilityState === 'visible'
}
function motionChanged() {
  if (motionPreference?.matches) paused.value = true
}
watch(canAdvance, schedule)
watch(
  () => props.comics.length,
  () => select(current.value),
)
onMounted(() => {
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  paused.value = motionPreference.matches
  motionPreference.addEventListener('change', motionChanged)
  visibilityChanged()
  document.addEventListener('visibilitychange', visibilityChanged)
  observer = new IntersectionObserver(
    ([entry]) => {
      inView.value = Boolean(entry?.isIntersecting)
    },
    { threshold: 0.15 },
  )
  if (container.value) observer.observe(container.value)
  ready.value = true
})
onBeforeUnmount(() => {
  clearTimer()
  observer?.disconnect()
  motionPreference?.removeEventListener('change', motionChanged)
  document.removeEventListener('visibilitychange', visibilityChanged)
})
onActivated(() => {
  active.value = true
})
onDeactivated(() => {
  active.value = false
  hovering.value = false
  focused.value = false
  clearTimer()
})
</script>

<template>
  <section
    ref="container"
    class="hero-card"
    :aria-label="t('Featured comics')"
    @pointerenter="hovering = $event.pointerType === 'mouse'"
    @pointerleave="hovering = false"
    @focusin="focusIn"
    @focusout="focusOut"
  >
    <ComicLink
      v-if="hero"
      :key="hero.id"
      :comic="hero"
    >
      <ComicArt
        :cover="hero.cover"
        :title="hero.title"
        :url="hero.bannerUrl || hero.coverUrl"
      />
      <div class="hero-caption">
        <span class="status-pill">{{ t(hero.status === 'Completed' ? 'End' : 'Up') }}</span>
        <h1>{{ hero.title }}</h1>
        <p>{{ hero.genres.map((genre) => t(genre)).join(' · ') }}</p>
      </div>
    </ComicLink>
    <div
      v-if="comics.length > 1"
      class="hero-controls"
    >
      <button
        class="hero-playback"
        :aria-label="t(paused ? 'Play slideshow' : 'Pause slideshow')"
        @click="togglePlayback"
      >
        <AppIcon
          :name="paused ? 'Play' : 'Pause'"
          :size="13"
        />
      </button>
      <div class="hero-dots">
        <button
          v-for="(item, index) in comics"
          :key="item.id"
          :class="{ active: index === current }"
          :aria-label="`${t('Featured')} ${index + 1}`"
          :aria-pressed="current === index"
          @click="select(index)"
        >
          <span />
        </button>
      </div>
    </div>
  </section>
</template>
