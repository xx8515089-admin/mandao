<script setup lang="ts">
defineProps<{ error?: unknown, pending?: boolean, overlay?: boolean, inline?: boolean }>()
defineEmits<{ retry: [] }>()
const { t } = useLocale()
</script>

<template>
  <div
    v-if="pending"
    class="api-loading"
    :class="{ 'api-loading-page': !inline || overlay, 'api-loading-inline': inline && !overlay, 'api-loading-overlay': overlay }"
    role="status"
  >
    <span
      class="api-loading-indicator"
      aria-hidden="true"
    ><span class="api-loading-spinner" /></span>
    <span class="sr-only">{{ t('Loading…') }}</span>
  </div>
  <div
    v-else-if="error"
    class="empty-state"
    role="alert"
  >
    <p>{{ error instanceof Error ? error.message : String(error) }}</p>
    <button
      class="button outline"
      @click="$emit('retry')"
    >
      {{ t('Try again') }}
    </button>
  </div>
</template>

<style scoped>
.api-loading { display: grid; place-items: center; }
.api-loading-indicator { display: grid; place-items: center; }
.api-loading-page {
  position: fixed;
  inset: 0;
  z-index: 30;
  width: min(100%, var(--app-width));
  margin: 0 auto;
  padding: 0;
  pointer-events: none;
}
.api-loading-inline { min-height: 128px; padding: 24px 15px; }
.app-sheet .api-loading-page { position: absolute; width: 100%; }
.api-loading-overlay {
  background: color-mix(in srgb, var(--paper) 62%, transparent);
  pointer-events: auto;
  touch-action: none;
  overscroll-behavior: contain;
}
.api-loading-spinner {
  width: 28px;
  height: 28px;
  border: 3px solid var(--line);
  border-top-color: var(--orange);
  border-radius: 50%;
  animation: api-loading-spin 0.8s linear infinite;
}
@keyframes api-loading-spin {
  to { transform: rotate(360deg); }
}
</style>
