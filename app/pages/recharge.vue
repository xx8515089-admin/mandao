<script setup lang="ts">
const { t } = useLocale()
const { user } = useAccount()
useSeoMeta({ title: 'Get Coins · MANDO' })
</script>

<template>
  <div class="page-container inner-page reader-account">
    <NuxtLink
      class="account-back"
      to="/account"
    ><AppIcon
      name="ArrowLeft"
      :size="16"
    />{{ t('Account') }}</NuxtLink>
    <div class="account-heading">
      <h1>{{ t('Get Coins') }}</h1><NuxtLink to="/account/orders">{{ t('Transactions') }}</NuxtLink>
    </div>
    <section class="balance-card">
      <div><span>{{ t('Available balance') }}</span><strong>{{ user?.balance ?? '—' }}<small>{{ t('Coins') }}</small></strong></div>
    </section>
    <section class="account-panel">
      <PurchasePanel kind="coin" />
    </section>
  </div>
</template>
