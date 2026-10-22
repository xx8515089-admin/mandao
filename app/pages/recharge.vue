<script setup lang="ts">
const { t } = useLocale()
const route = useRoute()
const router = useRouter()
const kind = computed({
  get: (): 'member' | 'coin' => route.query.type === 'member' ? 'member' : 'coin',
  set: (value) => { void router.replace({ query: { ...route.query, type: value } }) },
})
// Only the Me > Get Coins entry explicitly enables the category switch.
const showTabs = computed(() => route.query.tabs === '1')
const busy = ref(false)
function goBack(event: MouseEvent) {
  if (busy.value) {
    event.preventDefault()
    return
  }
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const previous = window.history.state?.back
  if (typeof previous === 'string' && previous.startsWith('/') && !previous.startsWith('//')) {
    event.preventDefault()
    router.back()
  }
}
useSeoMeta({ title: 'Recharge · MANDO' })
</script>

<template>
  <div class="recharge-page">
    <header class="recharge-header">
      <NuxtLink
        to="/me"
        replace
        :aria-label="t('Back')"
        @click="goBack"
      ><AppIcon
        name="ChevronLeft"
        :size="23"
      /></NuxtLink>
      <h1>{{ t('Recharge') }}</h1>
      <NuxtLink
        to="/account/orders"
        :aria-label="t('Order management')"
      ><AppIcon
        name="Receipt"
        :size="20"
      /></NuxtLink>
    </header>
    <RechargePanel
      v-model:kind="kind"
      class="recharge-content"
      :show-tabs="showTabs"
      sticky
      @busy="busy = $event"
    />
  </div>
</template>

<style scoped>
.recharge-page { min-height: 100dvh; }
.recharge-header { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center; gap: 8px; padding: calc(8px + env(safe-area-inset-top)) 12px 8px; }
.recharge-header a { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; }
.recharge-header a:hover { color: var(--orange); }
.recharge-header h1 { font-size: 18px; font-weight: 600; text-align: center; letter-spacing: -.3px; }
.recharge-content { padding: 8px 20px 0; }
@media (max-width: 360px) {
  .recharge-content { padding-inline: 16px; }
}
</style>
