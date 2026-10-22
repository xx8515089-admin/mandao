<script setup lang="ts">
const route = useRoute()
const { t } = useLocale()
const { find } = useHomeCollection()
const selectedTab = useHomeTab()
const id = computed(() => String(route.params.id || ''))
const collection = computed(() => find(id.value))
const title = computed(() => collection.value?.title || t('See all'))
function restoreHomeTab() {
  if (collection.value?.groupId) selectedTab.value = collection.value.groupId
}
useSeoMeta({ title: () => `${title.value} · MANDO` })
</script>

<template>
  <div class="page-container more-page">
    <header class="more-heading">
      <NuxtLink
        to="/"
        class="icon-button"
        :aria-label="t('Back')"
        @click="restoreHomeTab"
      ><AppIcon name="ArrowLeft" /></NuxtLink>
      <h1>{{ title }}</h1>
    </header>
    <div
      v-if="collection?.comics.length"
      class="comic-grid more-grid"
      :data-home-collection="id"
    >
      <ComicCard
        v-for="(comic, index) in collection.comics"
        :key="comic.id"
        :comic="comic"
        :rank="collection.source === 'rank' ? index + 1 : undefined"
        compact
      />
    </div>
    <p
      v-else
      class="empty-state"
    >
      {{ t('No comics yet') }}
    </p>
  </div>
</template>

<style scoped>
.more-page { padding-bottom: 30px; }
.more-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 0;
}
.more-heading .icon-button { flex-shrink: 0; }
.more-heading h1 {
  min-width: 0;
  font-size: 20px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.more-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
</style>
