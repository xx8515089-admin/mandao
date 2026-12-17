<script setup lang="ts">
import type { Comic } from '~/types/comic'

defineProps<{ comic: Comic }>()
const { remember } = useComicPreview()
</script>

<template>
  <NuxtLink
    :to="`/comic/${comic.id}`"
    prefetch-on="interaction"
    @click="remember(comic)"
  >
    <slot />
  </NuxtLink>
</template>
