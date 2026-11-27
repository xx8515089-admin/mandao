<script setup lang="ts">
const container = ref<HTMLElement>()
const visible = ref(true)
const reservedHeight = ref(0)
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (!container.value || !('IntersectionObserver' in window) || !matchMedia('(pointer: coarse)').matches) return
  observer = new IntersectionObserver(([entry]) => {
    if (!entry || !container.value?.isConnected) return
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
