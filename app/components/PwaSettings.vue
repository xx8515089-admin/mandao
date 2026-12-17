<script setup lang="ts">
const { t } = useLocale()
const { updateAvailable, updating, update } = usePwa()
</script>

<template>
  <section
    v-if="updateAvailable"
    class="pwa-settings"
    :aria-label="t('ManDao app')"
  >
    <div class="pwa-update">
      <span>{{ t('A new version is ready') }}</span>
      <button
        :disabled="updating"
        @click="update()"
      >
        {{ t(updating ? 'Updating…' : 'Update now') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.pwa-settings { margin-top: 16px; border: 1px solid var(--line); border-radius: 17px; background: var(--surface); overflow: hidden; }
.pwa-update { display: flex; gap: 14px; align-items: center; justify-content: space-between; padding: 14px 16px; font-size: 12px; }
.pwa-update button { flex-shrink: 0; min-height: 40px; padding: 8px 12px; border-radius: 10px; color: var(--accent-ink); background: var(--orange); font-weight: 600; }
</style>
