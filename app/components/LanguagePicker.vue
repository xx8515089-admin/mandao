<script setup lang="ts">
const { locale, t } = useLocale()
const { openSheet } = useSheet()
</script>

<template>
  <button
    class="select-trigger"
    :aria-label="t('Language')"
    @click="openSheet('language')"
  >
    {{ locale === 'pt-BR' ? 'PT' : locale.toUpperCase() }}<AppIcon
      name="ChevronDown"
      :size="14"
    />
  </button>
</template>
