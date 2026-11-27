<script setup lang="ts">
import type { HomeWeekDay, WeekDay } from '~/types/home'
import { WEEK_DAYS } from '~/utils/homeLayout'

const props = defineProps<{ days?: HomeWeekDay[], day: WeekDay, pending?: boolean, error?: unknown }>()
const emit = defineEmits<{ select: [day: WeekDay], retry: [] }>()
const { t, localeTag } = useLocale()
const panelId = useId()
const selectedComics = computed(() => props.days?.find(item => item.day === props.day)?.comics || [])
const weekdays = computed(() => WEEK_DAYS.map((day) => {
  // 2024-01-01 is a Monday. UTC keeps the label stable across time zones.
  const date = new Date(Date.UTC(2024, 0, day))
  return {
    day,
    short: new Intl.DateTimeFormat(localeTag.value, { weekday: 'short', timeZone: 'UTC' }).format(date),
    label: new Intl.DateTimeFormat(localeTag.value, { weekday: 'long', timeZone: 'UTC' }).format(date),
  }
}))
</script>

<template>
  <div class="home-weekly">
    <div
      class="home-weekdays"
      role="group"
      :aria-label="t('Weekly recommendations')"
    >
      <button
        v-for="weekday in weekdays"
        :key="weekday.day"
        type="button"
        :data-week-day="weekday.day"
        :aria-label="weekday.label"
        :aria-pressed="day === weekday.day"
        :aria-controls="panelId"
        @click="emit('select', weekday.day)"
      >
        {{ weekday.short }}
      </button>
    </div>
    <div
      :id="panelId"
      class="home-weekly-content"
      :data-selected-day="day"
      aria-live="polite"
    >
      <ApiState
        inline
        :pending="pending"
        :error="error"
        @retry="emit('retry')"
      />
      <template v-if="!pending && !error">
        <div
          v-if="selectedComics.length"
          :key="day"
          class="catalog-rail"
        >
          <ComicCard
            v-for="(comic, index) in selectedComics"
            :key="index"
            :comic="comic"
            compact
          />
        </div>
        <p
          v-else
          class="empty-state"
        >
          {{ t('No comics yet') }}
        </p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.home-weekly-content :deep(.empty-state) { padding: 24px 15px; }
.home-weekdays { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; margin-bottom: 16px; }
.home-weekdays button { min-width: 0; padding: 9px 2px; border: 1px solid var(--line); border-radius: 9px; color: var(--muted); font-size: 11px; line-height: 1.4; }
.home-weekdays button[aria-pressed='true'] { background: var(--orange); border-color: var(--orange); color: #fff; }
</style>
