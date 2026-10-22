<script setup lang="ts">
defineProps<{ inline?: boolean }>()
const { showNotice } = useSessionBinding()
const { t } = useLocale()
const { sheet } = useSheet()
</script>

<template>
  <div
    v-if="showNotice && (inline || !sheet)"
    class="session-change-notice"
    :class="{ 'session-change-notice-inline': inline }"
    role="alert"
  >
    <p>{{ t('Your account status changed. Please select your chapter or payment again to continue.') }}</p>
    <button
      class="icon-button"
      :aria-label="t('Close')"
      @click="showNotice = false"
    >
      <AppIcon
        name="X"
        :size="18"
      />
    </button>
  </div>
</template>

<style scoped>
.session-change-notice { position: fixed; z-index: 80; top: calc(16px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: calc(min(100%, var(--app-width)) - 32px); display: flex; align-items: center; gap: 12px; padding: 12px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: var(--ink); box-shadow: 0 8px 30px #0003; }
.session-change-notice p { flex: 1; margin: 0; font-size: 12px; line-height: 1.6; }
.session-change-notice button { flex-shrink: 0; }
.session-change-notice-inline { position: relative; top: auto; left: auto; transform: none; width: 100%; margin-bottom: 16px; box-shadow: none; }
</style>
