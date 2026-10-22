<script setup lang="ts">
defineProps<{ pending: boolean, error: string }>()
defineEmits<{ dismiss: [] }>()
const { t } = useLocale()
</script>

<template>
  <ApiState
    :pending="pending"
    overlay
  />
  <div
    v-if="error"
    class="chapter-navigation-error"
    role="alert"
  >
    <p>{{ t(error) }}</p>
    <button
      class="icon-button"
      :aria-label="t('Close')"
      @click="$emit('dismiss')"
    >
      <AppIcon
        name="X"
        :size="18"
      />
    </button>
  </div>
</template>

<style scoped>
.chapter-navigation-error { position: fixed; z-index: 40; bottom: calc(84px + env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); width: calc(min(100%, var(--app-width)) - 32px); display: flex; align-items: center; gap: 12px; padding: 12px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: var(--ink); box-shadow: 0 8px 30px #0003; }
.chapter-navigation-error p { flex: 1; margin: 0; font-size: 13px; line-height: 1.5; }
.chapter-navigation-error button { flex-shrink: 0; }
.app-sheet .chapter-navigation-error { position: relative; bottom: auto; left: auto; transform: none; width: 100%; margin-bottom: 16px; }
</style>
