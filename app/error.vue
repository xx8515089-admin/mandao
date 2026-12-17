<script setup lang="ts">
import type { NuxtError } from '#app'

const { t } = useLocale()
const props = defineProps<{ error: NuxtError<{ userMessage?: string }> }>()
const message = computed(
  () =>
    props.error.data?.userMessage
    || (props.error.statusCode === 404
      ? 'This page or chapter could not be found. Discover your next read from the home page.'
      : 'This page could not be loaded. Check your connection and try again.'),
)
function retry() {
  window.location.reload()
}
</script>

<template>
  <div class="app-shell">
    <div class="error-page">
      <img
        src="/favicon.svg"
        width="54"
        height="54"
        :alt="t('ManDao')"
      ><span>{{
        t(error.statusCode)
      }}</span>
      <h1>{{ t(error.statusCode === 404 ? 'Page not found' : 'Something went wrong') }}</h1>
      <p>{{ t(message) }}</p>
      <button
        v-if="error.statusCode !== 404"
        class="button outline"
        @click="retry"
      >
        {{ t('Try again') }}
      </button>
      <button
        class="button primary"
        @click="clearError({ redirect: '/' })"
      >
        {{ t('Back to home') }}
      </button>
    </div>
    <SiteCopyright />
  </div>
</template>
