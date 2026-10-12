<script setup lang="ts">
defineProps<{ page: number, total: number, size?: number, pending?: boolean }>()
defineEmits<{ change: [page: number] }>()
const { t } = useLocale()
</script>

<template>
  <nav
    v-if="total > (size || 21)"
    class="load-more"
    :aria-label="t('Pages')"
  >
    <button
      class="button outline"
      :disabled="pending || page <= 1"
      @click="$emit('change', page - 1)"
    >
      {{ t('Previous') }}
    </button>
    <span>{{ page }} / {{ Math.ceil(total / (size || 21)) }}</span>
    <button
      class="button outline"
      :disabled="pending || page * (size || 21) >= total"
      @click="$emit('change', page + 1)"
    >
      {{ t('Next') }}
    </button>
  </nav>
</template>
