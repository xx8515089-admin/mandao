<script setup lang="ts">
const { t } = useLocale()
const props = defineProps<{ src: string, alt: string, eager?: boolean }>()
const emit = defineEmits<{ loaded: [] }>()
const failed = ref(false)
const attempt = ref(0)
const image = ref<HTMLImageElement | null>(null)
onMounted(() => {
  if (!image.value?.complete) return
  if (image.value.naturalWidth) emit('loaded')
  else failed.value = true
})
watch(
  () => props.src,
  () => {
    failed.value = false
  },
)
function retry() {
  attempt.value++
  failed.value = false
}
</script>

<template>
  <div
    v-if="failed"
    class="reader-image-error"
    role="status"
  >
    <AppIcon
      name="BookOpen"
      :size="28"
    />
    <p>{{ t(alt) }} {{ t('· Image failed to load') }}</p>
    <button
      class="button outline"
      @click="retry"
    >
      <AppIcon
        name="RotateCcw"
        :size="16"
      />{{ t('Retry page') }}
    </button>
  </div>
  <img
    v-else
    ref="image"
    :key="attempt"
    :src="src"
    :alt="t(alt)"
    :loading="eager ? 'eager' : 'lazy'"
    class="reader-page"
    @load="emit('loaded')"
    @error="failed = true"
  >
</template>
