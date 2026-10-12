<script setup lang="ts">
defineProps<{ error?: unknown, pending?: boolean }>()
defineEmits<{ retry: [] }>()
const { t } = useLocale()
</script>

<template>
  <div
    v-if="pending"
    class="empty-state api-loading"
    role="status"
  >
    <span
      class="api-loading-spinner"
      aria-hidden="true"
    />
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
