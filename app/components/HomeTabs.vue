<script setup lang="ts">
import type { HomeGroup } from '~/types/home'

defineProps<{ groups: HomeGroup[], selectedId?: string }>()
const route = useRoute()
const { t } = useLocale()
const selectedTab = useHomeTab()
function select(id: string) {
  selectedTab.value = id
  if (route.path !== '/') return navigateTo('/')
}
</script>

<template>
  <nav
    v-if="groups.length"
    class="home-tabs"
    :aria-label="t('Discover')"
  >
    <button
      v-for="group in groups"
      :key="group.id"
      type="button"
      :class="{ active: group.id === selectedId }"
      :aria-pressed="group.id === selectedId"
      :data-home-tab="group.id"
      @click="select(group.id)"
    >
      {{ group.title }}
    </button>
  </nav>
</template>
