<script setup lang="ts">
import { languageOptions } from '~/locales/messages'
import { apiMessage } from '~/utils/api'
import type { SigninInit, SigninResult } from '~/types/backend'

definePageMeta({ alias: '/me' })
const { t, locale } = useLocale()
const { user, loggedIn, revision, accountError, refresh: refreshAccount } = useAccount()
const api = useApi()
const signingIn = ref(false)
const signinMessage = ref('')
async function retryAccount() {
  try {
    await refreshAccount()
  }
  catch (error) { accountError.value = apiMessage(error) }
}
const { data: signin, error: signinError, refresh: refreshSignin } = await useAsyncData('account-signin', async () => (await api<SigninInit>('/api/activity/signin/init')).data, { watch: [revision] })
const checkedIn = computed(() => signin.value?.signinInfo?.todaySignin === true)
async function checkIn() {
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  if (signingIn.value || checkedIn.value) return
  signingIn.value = true
  try {
    await api<SigninResult>('/api/activity/signin/signin', { method: 'POST',
    })
    await refreshAccount()
    await refreshSignin()
    signinMessage.value = 'Checked in.'
  }
  catch (error) { signinMessage.value = apiMessage(error) }
  finally { signingIn.value = false }
}
const { automaticUnlock, toggleUnlock } = useAccountPreferences()
const { openSheet } = useSheet()
const language = computed(() => languageOptions.find(item => item.value === locale.value)?.label)
const accountLinks = [
  { label: 'Account management', to: '/account/settings', icon: 'UserRound' },
  { label: 'Coin history', to: '/account/coins', icon: 'Wallet' },
  { label: 'Order management', to: '/account/orders', icon: 'Receipt' },
] as const
useSeoMeta({ title: 'Me · MANDO' })
</script>

<template>
  <div class="page-container inner-page me-page">
    <header class="page-heading">
      <div>
        <span class="page-kicker">MANDO</span>
        <h1>{{ t('Me') }}</h1>
      </div>
      <span class="account-avatar"><AppIcon
        name="UserRound"
        :size="25"
      /></span>
    </header>
    <button
      v-if="!loggedIn"
      class="button primary sign-in-button"
      @click="openSheet('login')"
    >
      {{ t('Sign in') }}<AppIcon
        name="ArrowRight"
        :size="18"
      />
    </button>
    <section
      v-else
      class="account-panel"
    >
      <h2>{{ user?.nickname || user?.email }}</h2>
      <NuxtLink
        to="/recharge"
        class="text-link"
      >{{ t('Available balance') }}: {{ user?.balance ?? '—' }} {{ t('Coins') }}</NuxtLink>
      <p v-if="user?.member === 1">
        {{ t('Premium membership') }} · {{ user?.memberDate || '' }}
      </p>
      <button
        class="button outline"
        :disabled="signingIn || Boolean(checkedIn)"
        @click="checkIn"
      >
        {{ t(checkedIn ? 'Checked in' : 'Daily check-in') }}
      </button>
      <p
        v-if="signinMessage"
        role="status"
      >
        {{ t(signinMessage) }}
      </p>
      <ApiState
        :error="signinError"
        @retry="refreshSignin()"
      />
    </section>
    <ApiState
      :error="accountError"
      @retry="retryAccount"
    />
    <PremiumBanner />
    <section
      class="menu-section"
      :aria-label="t('Your account')"
    >
      <h2 class="menu-heading">
        {{ t('Your account') }}
      </h2>
      <div class="me-menu">
        <NuxtLink
          v-for="item in accountLinks"
          :key="item.to"
          :to="item.to"
          class="me-row"
        >
          <AppIcon
            :name="item.icon"
            :size="18"
          /><span>{{ t(item.label) }}</span><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </NuxtLink>
      </div>
    </section>
    <section
      class="menu-section"
      :aria-label="t('Reading & preferences')"
    >
      <h2 class="menu-heading">
        {{ t('Reading & preferences') }}
      </h2>
      <div class="me-menu">
        <button
          class="me-row"
          @click="openSheet('language')"
        >
          <AppIcon
            name="Globe"
            :size="18"
          /><span>{{ t('Language') }}</span><small>{{ language }}</small><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </button>
        <button
          class="me-row"
          @click="openSheet('appearance')"
        >
          <AppIcon
            name="Moon"
            :size="18"
          /><span>{{ t('Appearance') }}</span><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </button>
        <div class="me-row">
          <AppIcon
            name="BookOpen"
            :size="18"
          /><span id="auto-unlock-label">{{
            t('Automatic unlock')
          }}</span>
          <button
            class="setting-switch"
            role="switch"
            :aria-checked="automaticUnlock"
            aria-labelledby="auto-unlock-label"
            @click="toggleUnlock"
          >
            <span />
          </button>
        </div>
      </div>
    </section>
    <p
      v-if="automaticUnlock"
      class="account-local-note"
    >
      {{ t('Paid chapters will use your coins automatically while reading.') }}
    </p>
    <section
      class="menu-section"
      :aria-label="t('Feedback')"
    >
      <div class="me-menu">
        <NuxtLink
          to="/account/characters"
          class="me-row"
        ><AppIcon
          name="Sparkles"
          :size="18"
        /><span>{{ t('AI Characters') }}</span><AppIcon
          name="ChevronRight"
          :size="15"
        /></NuxtLink>
        <button
          class="me-row"
          @click="openSheet('feedback')"
        >
          <AppIcon
            name="MessageSquare"
            :size="18"
          /><span>{{ t('Feedback') }}</span><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </button>
      </div>
      <footer class="account-legal">
        <NuxtLink to="/account/terms">{{ t('Terms of Service') }}</NuxtLink><span>·</span><NuxtLink to="/account/privacy">{{ t('Privacy Policy') }}</NuxtLink>
      </footer>
    </section>
  </div>
</template>
