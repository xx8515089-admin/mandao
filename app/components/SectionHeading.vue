<script setup lang="ts">
const { t } = useLocale()
defineProps<{ title: string, subtitle?: string, to?: string, label?: string, eyebrow?: string }>()
defineEmits<{ navigate: [] }>()
</script>

<template>
  <div class="section-heading">
    <div>
      <span
        v-if="eyebrow"
        class="eyebrow"
      >{{ t(eyebrow) }}</span>
      <h2>
        {{ t(title) }}<span
          v-if="subtitle"
          class="heading-subtitle"
        >{{ t(subtitle) }}</span>
      </h2>
    </div>
    <NuxtLink
      v-if="to"
      :to="to"
      class="text-link"
      @click="$emit('navigate')"
    >{{ t(label || 'View all') }}<AppIcon
      name="ArrowRight"
      :size="16"
    /></NuxtLink>
  </div>
</template>
