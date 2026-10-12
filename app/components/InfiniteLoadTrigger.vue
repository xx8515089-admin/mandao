<script setup lang="ts">
const props = defineProps<{ pending: boolean, error?: unknown, hasMore: boolean }>()
const emit = defineEmits<{ load: [] }>()
const { t } = useLocale()
const target = useTemplateRef<HTMLDivElement>('target')
let observer: IntersectionObserver | undefined
function observe() {
  observer?.disconnect()
  if (target.value && props.hasMore && !props.pending && !props.error) observer?.observe(target.value)
}
onMounted(() => {
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting) && props.hasMore && !props.pending && !props.error) emit('load')
    }, { rootMargin: '240px 0px' })
    observe()
  }
})
watch([target, () => props.hasMore, () => props.pending, () => props.error], observe, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    ref="target"
    class="infinite-loader"
    data-testid="infinite-loader"
    aria-live="polite"
  >
    <p v-if="pending">
      {{ t('Loading more comics…') }}
    </p>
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
      {{ t('All comics loaded') }}
    </p>
  </div>
</template>

<style scoped>
.infinite-loader { display: grid; place-items: center; min-height: 80px; padding: 20px 0; color: var(--muted); font-size: 12px; }
.infinite-loader .empty-state { padding: 12px 0; }
</style>
