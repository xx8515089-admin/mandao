<script setup lang="ts">
const { effectiveChannel } = useNuxtApp().$entry
</script>

<template>
  <footer
    v-if="!effectiveChannel"
    class="site-copyright"
    lang="zh-Hant"
  >
    © 香港金昌源實業有限公司
  </footer>
</template>
