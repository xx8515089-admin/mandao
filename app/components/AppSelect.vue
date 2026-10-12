<script setup lang="ts">
interface Option {
  value: string
  label: string
  description?: string
  icon?: 'Flame' | 'Star' | 'Clock'
}
const props = defineProps<{
  modelValue: string
  options: readonly Option[]
  label: string
  menuLabel?: string
  triggerLabel?: string
  icon?: 'SlidersHorizontal' | 'BookOpen'
  tone?: 'dark' | 'light'
  compact?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t } = useLocale()
const route = useRoute()
const open = ref(false)
const current = computed(() => props.options.find(option => option.value === props.modelValue))
function choose(value: string) {
  open.value = false
  emit('update:modelValue', value)
}
watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)
</script>

<template>
  <button
    class="select-trigger"
    :class="{ 'is-compact': compact }"
    type="button"
    :aria-label="t(label)"
    :aria-expanded="open"
    aria-haspopup="dialog"
    :disabled="!options.length"
    @click="open = true"
    @keydown.down.prevent="open = true"
  >
    <AppIcon
      v-if="icon"
      :name="icon"
      :size="16"
    /><span>{{
      t(triggerLabel || current?.label || 'Select an option')
    }}</span><AppIcon
      name="ChevronDown"
      :size="15"
    />
  </button>
  <AppSheet
    :open="open"
    :title="t(menuLabel || label)"
    @close="open = false"
  >
    <div class="sheet-options">
      <button
        v-for="option in options"
        :key="option.value"
        :aria-pressed="option.value === modelValue"
        @click="choose(option.value)"
      >
        <AppIcon
          v-if="option.icon"
          :name="option.icon"
          :size="19"
        /><span>{{ t(option.label)
        }}<small v-if="option.description">{{ t(option.description) }}</small></span><AppIcon
          v-if="option.value === modelValue"
          name="Check"
          :size="18"
        />
      </button>
    </div>
  </AppSheet>
</template>

<style scoped>
.select-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 8px;
  min-height: 38px;
  padding: 8px 12px;
  font-size: 12px;
}
.select-trigger span {
  flex: 1;
  text-align: left;
}
.sheet-options small {
  display: block;
  color: var(--muted);
  font-size: 11px;
  margin-top: 5px;
}
</style>
