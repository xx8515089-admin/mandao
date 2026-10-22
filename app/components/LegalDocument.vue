<script setup lang="ts">
defineProps<{ src: string, title: string }>()
const { t } = useLocale()
const router = useRouter()
const loaded = ref(false)

function goBack(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  // Vue Router records in-app history, including the originating login sheet.
  const previous = window.history.state?.back
  if (typeof previous === 'string' && previous.startsWith('/') && !previous.startsWith('//')) {
    event.preventDefault()
    router.back()
  }
}
</script>

<template>
  <section class="legal-view">
    <header class="legal-view-header">
      <NuxtLink
        to="/me"
        replace
        class="legal-view-back"
        :aria-label="t('Back')"
        @click="goBack"
      >
        <AppIcon
          name="ChevronLeft"
          :size="22"
        />
      </NuxtLink>
      <h1>{{ title }}</h1>
    </header>
    <div class="legal-view-body">
      <ApiState
        v-if="!loaded"
        pending
      />
      <iframe
        :src="`${src}?embedded=1`"
        :title="title"
        class="legal-view-document"
        :class="{ 'is-loaded': loaded }"
        @load="loaded = true"
      />
    </div>
  </section>
</template>

<style scoped>
.legal-view { display: flex; flex-direction: column; height: 100dvh; background: #121315; color: #f3f1ed; }
.legal-view-header { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center; gap: 8px; flex-shrink: 0; padding: calc(8px + env(safe-area-inset-top)) 12px 8px; border-bottom: 1px solid #ffffff12; }
.legal-view-back { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; }
.legal-view-back:hover { color: var(--orange); }
.legal-view-header h1 { margin: 0; text-align: center; font-size: 17px; line-height: 1.3; font-weight: 600; letter-spacing: -.3px; }
.legal-view-body { position: relative; flex: 1; min-height: 0; }
.legal-view-document { display: block; width: 100%; height: 100%; border: 0; visibility: hidden; }
.legal-view-document.is-loaded { visibility: visible; }
@media (max-width: 360px) { .legal-view-header h1 { font-size: 16px; } }
</style>
