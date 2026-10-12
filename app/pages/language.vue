<script setup lang="ts">
import { languageOptions } from '~/locales/messages'

const { t, locale, setLocale } = useLocale()
useSeoMeta({ title: 'Language · MANDO' })
</script>

<template>
  <div class="page-container inner-page">
    <NuxtLink
      class="account-back"
      to="/me"
    ><AppIcon name="ArrowLeft" />{{ t('Me') }}</NuxtLink>
    <h1 class="simple-title">
      {{ t('Language') }}
    </h1>
    <div class="sheet-options">
      <button
        v-for="item in languageOptions"
        :key="item.value"
        :aria-pressed="locale === item.value"
        @click="setLocale(item.value)"
      >
        <span>{{ item.label }}</span><AppIcon
          v-if="locale === item.value"
          name="Check"
        />
      </button>
    </div>
  </div>
</template>
