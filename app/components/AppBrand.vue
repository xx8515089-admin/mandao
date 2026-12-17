<script setup lang="ts">
const { t } = useLocale()
defineProps<{ compact?: boolean, homeLogo?: boolean }>()
</script>

<template>
  <NuxtLink
    to="/"
    class="brand"
    :class="{ 'brand-compact': compact }"
    :aria-label="t('ManDao home')"
  >
    <span
      v-if="homeLogo"
      class="brand-home-logo"
    >
      <img
        src="/images/home-logo.png"
        width="1156"
        height="332"
        alt=""
      >
    </span>
    <template v-else>
      <img
        class="brand-mark"
        src="/favicon.svg"
        width="38"
        height="38"
        alt=""
      >
      <span
        class="brand-wordmark"
        aria-hidden="true"
      >
        <span class="brand-name">{{ t('ManDao') }}</span>
      </span>
    </template>
  </NuxtLink>
</template>

<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  border-radius: 7px;
}
.brand-home-logo {
  position: relative;
  display: block;
  height: 38px;
  aspect-ratio: 826 / 180;
  overflow: hidden;
}
.brand-home-logo img {
  /* Hide the transparent margins of the supplied artwork. */
  position: absolute;
  top: calc(-100% * 76 / 180);
  left: calc(-100% * 80 / 826);
  width: calc(100% * 1156 / 826);
  max-width: none;
  height: auto;
}
.brand-mark {
  display: block;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  filter: drop-shadow(0 3px 8px #f26c3b15);
}
.brand-wordmark {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 1px;
}
.brand-name {
  font-size: 23px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.6px;
  color: var(--ink);
}
.brand-english {
  font:
    700 8px/1 Arial,
    sans-serif;
  letter-spacing: 2.6px;
  color: #e8a88b;
}
.brand-compact .brand-mark {
  width: 31px;
  height: 31px;
}
.brand-compact .brand-name {
  font-size: 19px;
}
.brand-compact .brand-english {
  font-size: 7px;
  letter-spacing: -0.6px;
}
@media (max-width: 740px) {
  .brand-home-logo {
    height: 34px;
  }
  .brand-mark {
    width: 34px;
    height: 34px;
  }
  .brand-name {
    font-size: 21px;
  }
  .brand-english {
    font-size: 7px;
    letter-spacing: 2.6px;
  }
  .brand-wordmark {
    gap: 5px;
  }
}
</style>
