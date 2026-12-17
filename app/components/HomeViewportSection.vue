<script setup lang="ts">
const props = defineProps<{ deferInitial?: boolean }>()
const container = ref<HTMLElement>()
const visible = ref(!props.deferInitial)
const reservedHeight = ref(320)
let observer: IntersectionObserver | undefined

onMounted(() => {
  const recycle = matchMedia('(pointer: coarse)').matches
  if (!container.value || !('IntersectionObserver' in window) || (!recycle && !props.deferInitial)) {
    visible.value = true
    return
  }
  observer = new IntersectionObserver(([entry]) => {
    if (!entry || !container.value?.isConnected) return
    if (!recycle) {
      if (entry.isIntersecting) {
        visible.value = true
        observer?.disconnect()
      }
      return
    }
    if (!entry.isIntersecting && container.value.contains(document.activeElement)) return
    if (!entry.isIntersecting && visible.value) reservedHeight.value = entry.boundingClientRect.height
    visible.value = entry.isIntersecting
  }, { rootMargin: '240px 0px' })
  observer.observe(container.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    ref="container"
    style="display: flow-root"
    :style="{ minHeight: visible ? undefined : reservedHeight + 'px' }"
    :tabindex="visible ? undefined : 0"
    @focus="visible = true"
  >
    <slot v-if="visible" />
  </div>
</template>
