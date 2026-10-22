<script setup lang="ts">
const props = defineProps<{ pending: boolean, error?: unknown, hasMore: boolean, completeLabel?: string }>()
const emit = defineEmits<{ load: [] }>()
const { t } = useLocale()
const target = useTemplateRef<HTMLDivElement>('target')
let observer: IntersectionObserver | undefined
function observe() {
  observer?.disconnect()
  if (target.value && props.hasMore && !props.pending && !props.error) observer?.observe(target.value)
}
function configureObserver() {
  observer?.disconnect()
  if (typeof IntersectionObserver !== 'undefined') {
    // Fetch about one screen ahead so the next page can arrive before the
    // reader reaches the last row. Bound the distance on very small/large screens.
    const prefetchDistance = Math.min(1200, Math.max(600, window.innerHeight))
    observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting) && props.hasMore && !props.pending && !props.error) emit('load')
    }, { rootMargin: `0px 0px ${prefetchDistance}px 0px` })
    observe()
  }
}
onMounted(() => {
  configureObserver()
  window.addEventListener('resize', configureObserver, { passive: true })
})
watch([target, () => props.hasMore, () => props.pending, () => props.error], observe, { flush: 'post' })
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', configureObserver)
})
</script>

<template>
  <div
    ref="target"
    class="infinite-loader"
    data-testid="infinite-loader"
    aria-live="polite"
  >
    <ApiState
      v-if="pending"
      pending
      inline
    />
    <ApiState
      v-else-if="error"
      :error="error"
      @retry="emit('load')"
    />
    <button
      v-else-if="hasMore"
      type="button"
      class="button outline"
      @click="emit('load')"
    >
      {{ t('Load more') }}
    </button>
    <p v-else>
      {{ t(completeLabel || 'All comics loaded') }}
    </p>
  </div>
</template>

<style scoped>
.infinite-loader { display: grid; place-items: center; min-height: 80px; padding: 20px 0; color: var(--muted); font-size: 12px; }
.infinite-loader .empty-state { padding: 12px 0; }
.infinite-loader :deep(.api-loading-inline) { min-height: 40px; padding: 0; }
</style>
