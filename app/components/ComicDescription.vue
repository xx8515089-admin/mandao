<script setup lang="ts">
const props = defineProps<{ text: string }>()
const { t } = useLocale()
const descriptionId = useId()
const paragraph = shallowRef<HTMLParagraphElement | null>(null)
const expanded = ref(false)
const canExpand = ref(false)
const collapsedLines = 4
let observer: ResizeObserver | undefined
let mounted = false

function measure() {
  const element = paragraph.value
  if (!element) return
  const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight)
  canExpand.value = element.scrollHeight > lineHeight * collapsedLines + 1
  if (!canExpand.value) expanded.value = false
}
watch(() => props.text, async () => {
  expanded.value = false
  await nextTick()
  if (mounted) measure()
})
onMounted(() => {
  mounted = true
  observer = new ResizeObserver(measure)
  if (paragraph.value) observer.observe(paragraph.value)
  measure()
  document.fonts.ready.then(() => {
    if (mounted) measure()
  })
})
onBeforeUnmount(() => {
  mounted = false
  observer?.disconnect()
})
</script>

<template>
  <div class="comic-description">
    <p
      :id="descriptionId"
      ref="paragraph"
      class="detail-description"
      :class="{ 'is-collapsed': !expanded }"
    >
      {{ text.trim() }}
    </p>
    <button
      v-if="canExpand"
      class="description-toggle"
      :aria-expanded="expanded"
      :aria-controls="descriptionId"
      @click="expanded = !expanded"
    >
      {{ t(expanded ? 'Show less' : 'Read more') }}
      <AppIcon
        :name="expanded ? 'ChevronUp' : 'ChevronDown'"
        :size="14"
      />
    </button>
  </div>
</template>

<style scoped>
.detail-description {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.detail-description.is-collapsed {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
.description-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  color: var(--orange);
  font-size: 11px;
  font-weight: 500;
}
</style>
