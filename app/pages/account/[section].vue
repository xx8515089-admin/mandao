<script setup lang="ts">
const { t } = useLocale()
definePageMeta({ key: route => route.path })
const route = useRoute()
const sections = {
  settings: 'Account management', coins: 'Coin history', orders: 'Order management', subscription: 'Premium membership',
  feedback: 'Feedback', terms: 'Terms of Service', privacy: 'Privacy Policy', characters: 'AI Characters',
} as const
const section = computed(() => String(route.params.section))
if (!Object.hasOwn(sections, section.value)) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
const title = computed(() => sections[section.value as keyof typeof sections])
useSeoMeta({ title: () => `${t(title.value)} · MANDO` })
</script>

<template>
  <div class="page-container inner-page reader-account account-subpage">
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
    <AccountSettings v-if="section === 'settings'" />
    <template v-else-if="section === 'coins' || section === 'orders'">
      <NuxtLink
        class="text-link"
        to="/recharge"
      >{{ t('Get Coins') }}</NuxtLink>
      <NuxtLink
        v-if="section === 'orders'"
        class="text-link"
        to="/payment/result"
      >{{ t('Check pending payment') }}</NuxtLink>
      <AccountActivity :kind="section" />
    </template>
    <AccountSubscriptions v-else-if="section === 'subscription'" />
    <FeedbackForm v-else-if="section === 'feedback'" />
    <CharacterList v-else-if="section === 'characters'" />
    <section
      v-else
      class="account-panel legal-placeholder"
    >
      <AppIcon
        name="Shield"
        :size="32"
      /><h2>{{ t('Document not published yet') }}</h2>
      <NuxtLink
        class="text-link"
        to="/account/feedback"
      >{{ t('Feedback') }}</NuxtLink>
    </section>
  </div>
</template>
