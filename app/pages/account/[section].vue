<script setup lang="ts">
const { t } = useLocale()
definePageMeta({ key: route => route.path })
const route = useRoute()
const router = useRouter()
const sections = {
  settings: 'Account management', coins: 'Coin history', orders: 'Order management', subscription: 'Premium membership',
  feedback: 'Feedback', terms: 'Terms of Service', privacy: 'Privacy Policy', characters: 'AI Characters',
} as const
const section = computed(() => String(route.params.section))
if (!Object.hasOwn(sections, section.value)) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
const legalDocuments: Record<string, string> = { terms: '/terms_and_Conditions.html', privacy: '/privacy_Policy.html' }
const title = computed(() => sections[section.value as keyof typeof sections])
function goBack(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const previous = window.history.state?.back
  if (typeof previous === 'string' && previous.startsWith('/') && !previous.startsWith('//')) {
    event.preventDefault()
    router.back()
  }
}
useSeoMeta({ title: () => `${t(title.value)} · MANDO` })
</script>

<template>
  <LegalDocument
    v-if="legalDocuments[section]"
    :src="legalDocuments[section]!"
    :title="t(title)"
  />
  <div
    v-else
    :class="section === 'settings' ? 'account-management-page' : ['coins', 'orders'].includes(section) ? 'account-history-page' : 'page-container inner-page reader-account account-subpage'"
  >
    <header
      v-if="section === 'settings'"
      class="account-management-header"
    >
      <NuxtLink
        to="/me"
        replace
        :aria-label="t('Back')"
        @click="goBack"
      ><AppIcon
        name="ChevronLeft"
        :size="23"
      /></NuxtLink>
      <h1>{{ t(title) }}</h1>
    </header>
    <header
      v-else-if="['coins', 'orders'].includes(section)"
      class="account-history-header"
    >
      <NuxtLink
        class="account-history-back"
        to="/me"
        replace
        :aria-label="t('Back')"
        @click="goBack"
      ><AppIcon
        name="ChevronLeft"
        :size="23"
      /></NuxtLink>
      <h1>{{ t(title) }}</h1>
    </header>
    <template v-else>
      <NuxtLink
        class="account-back"
        to="/account"
      ><AppIcon
        name="ArrowLeft"
        :size="16"
      />{{ t('Account') }}</NuxtLink>
      <div class="account-heading">
        <h1>{{ t(title) }}</h1>
      </div>
    </template>
    <AccountSettings v-if="section === 'settings'" />
    <div
      v-else-if="section === 'coins' || section === 'orders'"
      class="account-history-content"
    >
      <AccountActivity :kind="section" />
    </div>
    <AccountSubscriptions v-else-if="section === 'subscription'" />
    <FeedbackForm
      v-else-if="section === 'feedback'"
      :order-id="typeof route.query.orderId === 'string' ? route.query.orderId : undefined"
    />
    <CharacterList v-else-if="section === 'characters'" />
  </div>
</template>

<style scoped>
.account-management-page { min-height: 100dvh; }
.account-management-header { display: grid; grid-template-columns: 40px minmax(0, 1fr) 40px; gap: 4px; align-items: center; padding: calc(4px + env(safe-area-inset-top)) 12px 4px; }
.account-management-header a { display: grid; place-items: center; width: 40px; height: 44px; border-radius: 50%; }
.account-management-header a:hover { color: var(--orange); }
.account-management-header h1 { margin: 0; text-align: center; font-size: 22px; font-weight: 600; line-height: 1.25; letter-spacing: -.6px; }
.account-history-page { min-height: 100dvh; }
.account-history-header { position: sticky; top: 0; z-index: 10; display: grid; grid-template-columns: 36px minmax(0, 1fr); align-items: center; gap: 8px; padding: calc(12px + env(safe-area-inset-top)) 20px 12px 12px; border-bottom: 1px solid var(--line); background: var(--paper); }
.account-history-back { display: grid; place-items: center; min-height: 40px; border-radius: 50%; }
.account-history-header h1 { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.3; letter-spacing: -.5px; }
.account-history-content { padding: 16px 20px 32px; }
@media (max-width: 360px) { .account-history-header h1 { font-size: 18px; } }
@media (max-width: 360px) { .account-management-header h1 { font-size: 18px; } }
</style>
