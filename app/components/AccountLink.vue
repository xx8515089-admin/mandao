<script setup lang="ts">
import type { AccountDestination } from '~/utils/sheets'

defineProps<{ to: AccountDestination }>()
const { loggedIn } = useAccount()
const { openSheet } = useSheet()
</script>

<template>
  <NuxtLink
    v-if="loggedIn"
    :to="to"
  >
    <slot />
  </NuxtLink>
  <button
    v-else
    type="button"
    @click="openSheet('login', { returnTo: to })"
  >
    <slot />
  </button>
</template>
