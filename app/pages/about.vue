<script setup lang="ts">
const { t } = useLocale()
useSeoMeta({ title: 'About MANDO' })
</script>

<template>
  <div class="page-container inner-page about-page">
    <h1>{{ t('Built for your next great read.') }}</h1>
    <p>{{ t('Discover comics, keep a library, and continue from your last chapter.') }}</p>
    <div class="about-note">
      <h2>{{ t('About MANDO') }}</h2>
      <p>
        {{
          t(
            'Discover published comics, browse chapters, and save your favorites to your account.',
          )
        }}
      </p>
      <p>
        {{
          t(
            'Reading progress and display preferences stay on this device. Sign in to manage saved comics, coins, and subscriptions.',
          )
        }}
      </p>
    </div>
    <NuxtLink
      to="/explore"
      class="button primary"
    >{{ t('Explore comics') }}<AppIcon
      name="ArrowRight"
      :size="18"
    /></NuxtLink>
  </div>
</template>
