<script setup lang="ts">
import type { HomeGroup } from '~/types/home'

defineProps<{ groups: HomeGroup[], selectedId?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const route = useRoute()
const { t } = useLocale()
const selectedTab = useHomeTab()
function tabStyle(title: string) {
  const name = title.trim().toLowerCase()
  if (name === 'top' || name === 'discover') return 'top'
  if (name === 'manhwa' || name === 'wstn') return name
}
function select(id: string) {
  if (route.path === '/') return emit('select', id)
  selectedTab.value = id
  return navigateTo('/')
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
      :data-tab-style="tabStyle(group.title)"
      @click="select(group.id)"
    >
      <span
        v-if="tabStyle(group.title)"
        class="home-tab-icon"
        aria-hidden="true"
      >
        <img
          :src="`/icons/home-${tabStyle(group.title)}.png`"
          alt=""
          width="18"
          height="18"
        >
        <img
          :src="`/icons/home-${tabStyle(group.title)}-active.png`"
          alt=""
          width="18"
          height="18"
        >
      </span>
      <span class="home-tab-title">{{ group.title }}</span>
    </button>
  </nav>
</template>

<style scoped>
.home-tabs {
  display: flex;
  gap: 4px;
  width: max-content;
  max-width: 100%;
  padding: 4px;
  margin-bottom: 16px;
  overflow-x: auto;
  scrollbar-width: none;
  border: 1px solid #ffffff24;
  border-radius: 999px;
  background: rgb(29 30 32 / 90%);
  box-shadow: 0 4px 14px #0003;
  backdrop-filter: blur(10px);
}
.home-tabs button {
  --tab-accent: var(--orange);
  position: relative;
  isolation: isolate;
  display: inline-flex;
  flex: 1 0 0;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: max-content;
  height: 36px;
  padding-inline: 12px;
  border-radius: 999px;
  color: #c5c6c8;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  transition: color 150ms ease-out;
}
.home-tabs button::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  border-radius: inherit;
  background: #fff;
  opacity: 0;
  pointer-events: none;
  content: '';
  transition: opacity 150ms ease-out;
}
.home-tabs button[data-tab-style='top'] { --tab-accent: #d6401d; }
.home-tabs button[data-tab-style='manhwa'] { --tab-accent: #236cae; }
.home-tabs button[data-tab-style='wstn'] { --tab-accent: #bd3159; }
.home-tabs button.active {
  color: var(--tab-accent);
  font-weight: 600;
}
.home-tabs button.active::before { opacity: 1; }
.home-tabs button:focus-visible {
  outline: 2px solid #fff;
  outline-offset: -2px;
  box-shadow: inset 0 0 0 4px #313438;
}
.home-tab-icon {
  display: grid;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
}
.home-tab-icon img {
  grid-area: 1 / 1;
  object-fit: contain;
}
.home-tab-icon img:last-child,
.home-tabs button.active .home-tab-icon img:first-child { opacity: 0; }
.home-tabs button.active .home-tab-icon img:last-child { opacity: 1; }
.home-tab-icon img { transition: opacity 150ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  .home-tabs button,
  .home-tabs button::before,
  .home-tab-icon img { transition: none; }
}
@media (max-width: 899px) {
  .home-tabs {
    position: fixed;
    z-index: 39;
    inset: auto auto calc(var(--bottom-nav-offset) + var(--bottom-nav-height) + 10px) 50%;
    width: min(calc(100% - 48px), 452px);
    margin: 0;
    transform: translateX(-50%);
    -webkit-backdrop-filter: blur(12px) saturate(130%);
    backdrop-filter: blur(12px) saturate(130%);
  }
  .home-tabs:has(> button:only-child) { width: 136px; }
  .home-tabs button { padding-inline: 8px; }
}
</style>
