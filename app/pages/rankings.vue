<script setup lang="ts">
import { normalizeQuery } from '~/utils/catalog'

const route = useRoute()
await navigateTo(
  { path: '/explore', query: { ...route.query, sort: normalizeQuery(route.query).sort } },
  { replace: true, redirectCode: 301 },
)
</script>

<template>
  <span />
</template>
