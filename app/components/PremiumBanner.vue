<script setup lang="ts">
const { t } = useLocale()
const { openSheet } = useSheet()
</script>

<template>
  <button
    class="premium-banner"
    @click="openSheet('premium')"
  >
    <span class="premium-emblem"><AppIcon
      name="Crown"
      :size="27"
    /></span>
    <span class="premium-copy"><span class="premium-eyebrow">ManDao PLUS</span><strong>{{ t('Your stories. Fewer limits.') }}</strong><small>{{ t('Premium membership') }}</small></span>
    <AppIcon
      name="ArrowRight"
      :size="19"
    />
  </button>
</template>
