<script setup lang="ts">
const { t } = useLocale()
const { canInstall, iosInstall, installing, updateAvailable, updating, install, update } = usePwa()
const showInstructions = ref(false)
</script>

<template>
  <section
    v-if="canInstall || iosInstall || updateAvailable"
    class="pwa-settings"
    :aria-label="t('MANDO app')"
  >
    <button
      v-if="canInstall || iosInstall"
      class="pwa-install"
      :disabled="installing"
      :aria-expanded="iosInstall ? showInstructions : undefined"
      :aria-controls="iosInstall ? 'pwa-ios-help' : undefined"
      @click="iosInstall ? showInstructions = !showInstructions : install()"
    >
      <img
        src="/favicon.svg"
        width="40"
        height="40"
        alt=""
      >
      <span><strong>{{ t('Install MANDO') }}</strong><small>{{ t('Your stories, one tap away') }}</small></span>
      <AppIcon
        name="Plus"
        :size="20"
      />
    </button>
    <p
      v-if="iosInstall && showInstructions"
      id="pwa-ios-help"
      class="pwa-help"
    >
      {{ t('In Safari, tap Share, then Add to Home Screen.') }}
    </p>
    <div
      v-if="updateAvailable"
      class="pwa-update"
    >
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
.pwa-install { width: 100%; display: flex; align-items: center; gap: 12px; padding: 16px; text-align: left; }
.pwa-install img, .pwa-install svg { flex-shrink: 0; }
.pwa-install > span { flex: 1; }
.pwa-install strong { display: block; font-size: 13px; font-weight: 600; }
.pwa-install small { display: block; margin-top: 3px; font-size: 10px; color: var(--muted); }
.pwa-install svg { color: var(--orange); }
.pwa-help { margin: 0; padding: 0 16px 16px; font-size: 12px; line-height: 1.7; color: var(--muted); }
.pwa-update { display: flex; gap: 14px; align-items: center; justify-content: space-between; padding: 14px 16px; font-size: 12px; }
.pwa-install ~ .pwa-update { border-top: 1px solid var(--line); }
.pwa-update button { flex-shrink: 0; min-height: 40px; padding: 8px 12px; border-radius: 10px; color: var(--accent-ink); background: var(--orange); font-weight: 600; }
</style>
