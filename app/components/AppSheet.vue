<script setup lang="ts">
const props = defineProps<{
  open: boolean
  title: string
  back?: boolean
  tall?: boolean
  recharge?: boolean
  centered?: boolean
  titleInContent?: boolean
  hideClose?: boolean
  contentKey?: string
}>()
const emit = defineEmits<{ close: [], closed: [], back: [] }>()
const { t } = useLocale()
const dialog = ref<HTMLDialogElement>()
const heading = ref<HTMLHeadingElement>()
const body = ref<HTMLDivElement>()
const titleId = useId()
const closing = ref(false)
let revision = 0
let previousFocus: HTMLElement | null = null
let previousOverflow = ''
let scrollLocked = false
function release() {
  if (!import.meta.client || !scrollLocked) return
  scrollLocked = false
  document.body.style.overflow = previousOverflow
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
  previousFocus = null
}
watch(
  // An asynchronously loaded sheet can start open before its dialog is mounted.
  [() => props.open, dialog],
  async ([open]) => {
    const request = ++revision
    await nextTick()
    const element = dialog.value
    if (!element || request !== revision) return
    if (open) {
      closing.value = false
      if (!element.open) {
        previousFocus = document.activeElement as HTMLElement
        previousOverflow = document.body.style.overflow
        scrollLocked = true
        document.body.style.overflow = 'hidden'
        element.showModal()
        heading.value?.focus({ preventScroll: true })
      }
    }
    else if (element.open) {
      closing.value = true
      await nextTick()
      // Keep the native focus trap and scroll lock until the exit finishes.
      // A paused/cancelled animation must never leave an invisible modal
      // trapping all clicks. The longest exit animation is 220ms.
      let closeTimer: ReturnType<typeof setTimeout> | undefined
      await Promise.race([
        Promise.allSettled(element.getAnimations().map(animation => animation.finished)),
        new Promise<void>((resolve) => { closeTimer = setTimeout(resolve, 300) }),
      ])
      clearTimeout(closeTimer)
      if (request !== revision || props.open) return
      element.close()
      closing.value = false
      release()
      emit('closed')
    }
  },
  { immediate: true },
)
watch(
  // A title can change while editing a form; only a different panel resets focus.
  () => props.contentKey ?? props.title,
  async () => {
    await nextTick()
    if (!props.open || !dialog.value?.open) return
    body.value?.scrollTo({ top: 0 })
    heading.value?.focus({ preventScroll: true })
  },
)
onBeforeUnmount(() => {
  revision++
  if (dialog.value?.open) {
    dialog.value.close()
  }
  release()
})
function backdrop(event: MouseEvent) {
  if (closing.value || event.target !== dialog.value) return
  const rect = dialog.value.getBoundingClientRect()
  if (
    event.clientX < rect.left
    || event.clientX > rect.right
    || event.clientY < rect.top
    || event.clientY > rect.bottom
  )
    emit('close')
}
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="app-sheet"
      :class="{ 'sheet-tall': tall, 'sheet-recharge': recharge, 'sheet-centered': centered, 'sheet-title-in-content': titleInContent, 'is-closing': closing }"
      :inert="closing"
      :aria-labelledby="titleId"
      @cancel.prevent="emit('close')"
      @click="backdrop"
    >
      <div
        v-if="!centered && !titleInContent"
        class="sheet-handle"
        aria-hidden="true"
      />
      <header class="sheet-header">
        <button
          v-if="back"
          class="icon-button"
          :aria-label="t('Back')"
          @click="emit('back')"
        >
          <AppIcon name="ArrowLeft" />
        </button>
        <h2
          :id="titleId"
          ref="heading"
          :class="{ 'sr-only': titleInContent }"
          tabindex="-1"
        >
          {{ title }}
        </h2>
        <button
          v-if="!hideClose"
          class="icon-button sheet-close"
          :aria-label="t('Close')"
          @click="emit('close')"
        >
          <AppIcon :name="centered ? 'X' : 'ChevronDown'" />
        </button>
      </header>
      <div
        :key="contentKey || title"
        ref="body"
        class="sheet-body"
      >
        <slot />
      </div>
    </dialog>
  </Teleport>
</template>
