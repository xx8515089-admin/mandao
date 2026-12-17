<script setup lang="ts">
const { t } = useLocale()
const props = defineProps<{ cover: number, title?: string, url?: string, priority?: boolean }>()
// The 1254px square atlas contains six 418 × 627 portrait covers.
const tile = computed(() => ((Math.trunc(props.cover) % 6) + 6) % 6)
const viewBox = computed(
  () => `${(tile.value % 3) * 418} ${Math.floor(tile.value / 3) * 627} 418 627`,
)
const failed = ref(false)
const image = ref<HTMLImageElement | null>(null)
onMounted(() => {
  if (image.value?.complete && !image.value.naturalWidth) failed.value = true
})
watch(
  () => props.url,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <div
    class="comic-art"
    :class="{ 'comic-art-failed': failed || (!url && cover < 0) }"
    role="img"
    :aria-label="t(title || 'Comic artwork')"
  >
    <svg
      v-if="!url && cover >= 0"
      class="comic-art-image"
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      focusable="false"
    >
      <image
        href="/images/comic-atlas.webp"
        width="1254"
        height="1254"
      />
    </svg>
    <img
      v-if="url && !failed"
      ref="image"
      class="comic-art-image"
      :src="url"
      :alt="t('')"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : undefined"
      decoding="async"
      @error="failed = true"
    >
    <span
      v-if="failed || (!url && cover < 0)"
      class="cover-placeholder"
    ><AppIcon
      name="BookOpen"
      :size="28"
    /><span>{{ t('Cover unavailable') }}</span></span>
  </div>
</template>
