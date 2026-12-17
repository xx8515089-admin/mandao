<script setup lang="ts">
import { languageOptions } from '~/locales/messages'
import { apiMessage } from '~/utils/api'

defineOptions({ name: 'AccountPage' })
definePageMeta({ alias: '/me', key: 'account', keepalive: true })
const { t, locale, date } = useLocale()
const { user, profilePreview, loggedIn, accountError, refresh: refreshAccount } = useAccount()
async function retryAccount() {
  try {
    await refreshAccount()
  }
  catch (error) { accountError.value = apiMessage(error) }
}
const { automaticUnlock, toggleUnlock, appearance } = useAccountPreferences()
const { openSheet } = useSheet()
const { canInstall, installGuide, installing, install } = usePwa()
const showInstallHelp = ref(false)
const canShowInstallHelp = computed(() => Boolean(installGuide.value) && !canInstall.value && !installing.value)
function handleInstall() {
  if (canInstall.value) {
    showInstallHelp.value = false
    void install()
  }
  else showInstallHelp.value = !showInstallHelp.value
}
const language = computed(() => languageOptions.find(item => item.value === locale.value)?.label)
const displayName = computed(() => user.value?.nickname || user.value?.email || user.value?.accountId || profilePreview.value?.nickname || t('Me'))
const avatar = computed(() => user.value?.profile?.trim() || profilePreview.value?.profile?.trim())
const avatarFailed = ref(false)
watch(avatar, () => {
  avatarFailed.value = false
})
const provider = computed(() => ({ google: 'Google', facebook: 'Facebook', apple: 'Apple', email: t('Email') } as Record<string, string>)[user.value?.type?.toLowerCase() || ''])
const appearanceLabel = computed(() => ({ dark: 'Dark', light: 'Light', system: 'System' } as Record<string, string>)[appearance.value] || 'System')
const accountLinks = [
  { label: 'Account management', to: '/account/settings', icon: 'UserRound' },
  { label: 'Manage membership', to: '/account/subscription', icon: 'Crown' },
  { label: 'Coin history', to: '/account/coins', icon: 'Wallet' },
  { label: 'Order management', to: '/account/orders', icon: 'Receipt' },
] as const
useSeoMeta({ title: 'Me' })
</script>

<template>
  <div class="page-container inner-page me-page">
    <header class="page-heading me-heading">
      <h1>{{ t('Me') }}</h1>
      <span class="me-wordmark">ManDao</span>
    </header>

    <section
      class="me-profile"
      :aria-label="t('Your account')"
    >
      <NuxtLink
        v-if="loggedIn"
        to="/account/settings"
        class="me-identity"
      >
        <span class="me-avatar">
          <img
            :src="avatar && !avatarFailed ? avatar : '/images/default-avatar.png'"
            alt=""
            referrerpolicy="no-referrer"
            @error="avatarFailed = true"
          >
        </span>
        <span class="me-identity-copy">
          <strong :title="displayName">{{ displayName }}</strong>
          <span class="me-identity-detail">
            <img
              v-if="provider === 'Google'"
              src="/icons/login-google.svg"
              alt=""
              width="14"
              height="14"
            >
            <AppIcon
              v-else
              name="Shield"
              :size="14"
            />
            <span>{{ provider || user?.email || t('Your account') }}</span>
          </span>
        </span>
        <AppIcon
          name="ChevronRight"
          :size="17"
        />
      </NuxtLink>
      <button
        v-else
        class="me-identity"
        @click="openSheet('login')"
      >
        <span class="me-avatar">
          <img
            v-if="avatar && !avatarFailed"
            :src="avatar"
            alt=""
            referrerpolicy="no-referrer"
            @error="avatarFailed = true"
          >
          <AppIcon
            v-else
            name="UserRound"
            :size="29"
          />
        </span>
        <span class="me-identity-copy"><strong>{{ profilePreview?.nickname || t('Sign in') }}</strong><small>{{ profilePreview ? t('Sign in') : t('Your next favorite is out there') }}</small></span>
        <span class="me-signin-arrow"><AppIcon
          name="ArrowRight"
          :size="19"
        /></span>
      </button>
    </section>
    <ApiState
      :error="accountError"
      @retry="retryAccount"
    />

    <section
      class="me-value-area"
      :aria-label="t('Premium membership')"
    >
      <NuxtLink
        class="me-membership"
        :class="{ 'is-member': user?.member === 1 }"
        to="/recharge?type=member"
      >
        <span class="me-membership-top">
          <span class="me-plus-label">ManDao <b>PLUS</b></span>
          <span
            v-if="user?.member === 1"
            class="me-member-status"
          ><AppIcon
            name="Check"
            :size="12"
          />{{ t('Active') }}</span>
        </span>
        <span class="me-membership-main">
          <span class="me-membership-copy">
            <strong>{{ t(user?.member === 1 ? 'Premium membership' : 'Get Premium') }}</strong>
            <span class="me-membership-caption">{{ t('Your stories. Fewer limits.') }}</span>
            <span
              v-if="user?.member === 1 && user.memberDate"
              class="me-member-expiry"
            >{{ t('Valid until') }} {{ date(user.memberDate) }}</span>
          </span>
          <span
            class="me-membership-art"
            aria-hidden="true"
          >
            <img
              src="/illustrations/premium-reading.webp"
              alt=""
              width="480"
              height="480"
              decoding="async"
            >
          </span>
        </span>
        <span class="me-membership-cta">
          <span>{{ t('View plans') }}</span>
          <AppIcon
            name="ArrowRight"
            :size="18"
          />
        </span>
      </NuxtLink>

      <div
        v-if="loggedIn"
        class="me-wallet"
      >
        <div class="me-wallet-main">
          <div class="me-balance">
            <img
              class="me-coin"
              src="/illustrations/coin-balance.webp"
              alt=""
              width="160"
              height="160"
              decoding="async"
            >
            <span class="me-balance-copy">
              <small>{{ t('Coin balance') }}</small>
              <strong>{{ user?.balance ?? '—' }} <span>{{ t('Coins') }}</span></strong>
            </span>
          </div>
          <NuxtLink
            to="/recharge?type=coin&tabs=1"
            class="me-topup"
          >
            <AppIcon
              name="Plus"
              :size="16"
            /><span>{{ t('Get Coins') }}</span>
          </NuxtLink>
        </div>
      </div>
    </section>

    <ClientOnly><PwaSettings /></ClientOnly>

    <section
      class="menu-section"
      :aria-label="t('Your account')"
    >
      <h2 class="menu-heading">
        {{ t('Your account') }}
      </h2>
      <div class="me-menu">
        <AccountLink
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
        </AccountLink>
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
          /><span>{{ t('Appearance') }}</span><small>{{ t(appearanceLabel) }}</small><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </button>
        <ClientOnly>
          <button
            v-if="canInstall || installGuide || installing"
            type="button"
            class="me-row"
            :disabled="installing"
            :aria-expanded="canShowInstallHelp ? showInstallHelp : undefined"
            :aria-controls="canShowInstallHelp ? 'pwa-install-help' : undefined"
            @click="handleInstall"
          >
            <AppIcon
              name="Plus"
              :size="18"
            />
            <span>{{ t('Install ManDao') }}</span>
            <AppIcon
              name="ChevronRight"
              :size="15"
            />
          </button>
          <p
            v-if="canShowInstallHelp"
            v-show="showInstallHelp"
            id="pwa-install-help"
            class="account-local-note me-install-help"
          >
            {{ t(installGuide) }}
          </p>
        </ClientOnly>
        <div class="me-row">
          <AppIcon
            name="BookOpen"
            :size="18"
          /><span id="auto-unlock-label">{{ t('Automatic unlock') }}</span><button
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
    <section
      class="menu-section me-support"
      :aria-label="t('Feedback')"
    >
      <div class="me-menu">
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
        <NuxtLink
          to="/account/terms"
          class="me-row"
        >
          <AppIcon
            name="FileText"
            :size="18"
          /><span>{{ t('Terms of Service') }}</span><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </NuxtLink>
        <NuxtLink
          to="/account/privacy"
          class="me-row"
        >
          <AppIcon
            name="Shield"
            :size="18"
          /><span>{{ t('Privacy Policy') }}</span><AppIcon
            name="ChevronRight"
            :size="15"
          />
        </NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.me-heading { margin-bottom: 22px; }
.me-heading h1 { margin: 0; font-size: 26px; }
.me-wordmark { color: var(--muted); font-size: 9px; letter-spacing: 2.6px; font-weight: 600; }
.me-profile { margin-bottom: 22px; }
.me-identity { display: flex; align-items: center; gap: 14px; width: 100%; text-align: left; }
.me-avatar { display: grid; place-items: center; flex: 0 0 62px; height: 62px; overflow: hidden; border-radius: 50%; background: linear-gradient(145deg, #ffc99a, #ef825e); color: #512d20; border: 3px solid var(--surface); box-shadow: 0 0 0 1px var(--line); }
.me-avatar img { width: 100%; height: 100%; object-fit: cover; }
.me-initial { font-size: 27px; font-weight: 600; }
.me-identity-copy { flex: 1; min-width: 0; }
.me-identity-copy strong { display: block; font-size: 17px; line-height: 1.5; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.me-identity-copy small { display: block; color: var(--muted); font-size: 11px; margin-top: 4px; }
.me-identity-detail { display: flex; align-items: center; gap: 6px; margin-top: 5px; color: var(--muted); font-size: 11px; }
.me-identity-detail span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.me-identity > svg { flex-shrink: 0; color: var(--muted); }
.me-signin-arrow { display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; background: var(--accent-soft); color: var(--orange); }
.me-value-area { display: grid; gap: 12px; }
.me-membership { display: grid; grid-template-columns: minmax(0, 1fr) 132px; gap: 12px 4px; align-items: center; position: relative; isolation: isolate; overflow: hidden; width: 100%; padding: 20px; border-radius: 22px; border: 1px solid #ffb28d; color: #35190f; text-align: left; background: radial-gradient(ellipse at 100% 0, #ffe6b7 0, transparent 65%), linear-gradient(115deg, #ff825c, #ffac75); box-shadow: inset 0 1px 0 #ffffff50, 0 8px 24px #ff704312; }
.me-membership::before { content: ''; position: absolute; z-index: -1; width: 220px; height: 220px; border-radius: 50%; right: -64px; top: -53px; background: #fff8dd26; border: 1px solid #fff8dd50; pointer-events: none; }
.me-membership-top { grid-column: 1; grid-row: 1; display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; min-height: 18px; color: #512617; }
.me-plus-label { font-size: 10px; letter-spacing: 2px; font-weight: 600; }
.me-plus-label b { margin-left: 3px; padding: 3px 6px; border-radius: 4px; background: #35190f; color: #ffe7cd; font-size: 8px; letter-spacing: 1px; }
.me-member-status { display: inline-flex; align-items: center; gap: 3px; color: #512617; font-size: 9px; }
.me-membership-main { display: contents; }
.me-membership-copy { grid-column: 1; grid-row: 2; min-width: 0; }
.me-membership-main strong { display: block; font-size: 29px; line-height: 1.08; letter-spacing: -.9px; font-weight: 700; text-wrap: balance; overflow-wrap: anywhere; hyphens: auto; }
.me-membership.is-member .me-membership-main strong { font-size: 23px; }
.me-membership-caption { display: block; margin-top: 8px; max-width: 180px; font-size: 11px; line-height: 1.5; color: #663821; }
.me-member-expiry { display: block; margin-top: 7px; font-size: 9px; color: #663821; }
.me-membership-art { grid-column: 2; grid-row: 1 / 4; display: block; width: 170px; margin-left: -15px; transform: rotate(-5deg); pointer-events: none; }
.me-membership-art img { display: block; width: 100%; height: auto; filter: drop-shadow(0 12px 9px #9c452430); }
.me-membership-cta { grid-column: 1; grid-row: 3; justify-self: start; display: inline-flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 42px; padding: 11px 15px; border-radius: 11px; background: #351e16; color: #fff0df; font-size: 11px; line-height: 1.4; font-weight: 600; box-shadow: 0 3px 8px #84331818; }
.me-membership-cta svg { flex-shrink: 0; }
.me-membership:hover .me-membership-cta { background: #512e20; }
.me-wallet { border-radius: 18px; border: 1px solid var(--line); background: var(--surface); overflow: hidden; }
.me-wallet-main { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; padding: 14px 16px; }
.me-balance { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }
.me-coin { width: 36px; height: 36px; object-fit: contain; flex-shrink: 0; }
.me-balance-copy { min-width: 0; }
.me-balance-copy small { display: block; font-size: 10px; line-height: 1.4; color: var(--muted); margin-bottom: 3px; }
.me-balance-copy strong { display: block; font-size: 23px; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.2; letter-spacing: -.6px; overflow-wrap: anywhere; }
.me-balance-copy strong span { font-size: 10px; letter-spacing: 0; font-weight: 400; color: var(--muted); }
.me-topup { display: inline-flex; align-items: center; justify-content: center; gap: 5px; flex-shrink: 0; max-width: 48%; min-height: 40px; padding: 10px 12px; border-radius: 11px; background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--orange) 24%, transparent); color: var(--orange); font-size: 11px; font-weight: 600; line-height: 1.4; text-align: center; }
.me-topup svg { flex-shrink: 0; }
.me-topup:focus-visible { outline-offset: -3px; }
.me-page .menu-section { margin-top: 22px; }
.me-page .menu-heading { font-size: 10px; letter-spacing: .6px; margin: 0 0 9px 3px; }
.me-page .me-menu { border-radius: 17px; }
.me-page .me-row { padding: 13px 16px; gap: 12px; min-height: 54px; font-size: 12px; }
.me-page .me-row > small { max-width: 35%; text-align: right; }
.me-install-help { margin: 0; padding: 10px 16px; }
.me-page .me-row > svg:last-child { width: 14px; }
.me-page .me-support { margin-top: 14px; }
@media (max-width: 360px) {
  .me-wallet-main { padding: 13px 12px; gap: 8px; }
  .me-balance { gap: 6px; }
  .me-coin { width: 32px; height: 32px; }
  .me-balance-copy strong { font-size: 23px; }
  .me-topup { padding-inline: 9px; }
  .me-membership { grid-template-columns: minmax(0, 1fr) 94px; gap: 10px 4px; padding: 17px 16px; }
  .me-membership-main strong { font-size: 26px; }
  .me-membership-caption { font-size: 10px; }
  .me-membership-art { width: 120px; margin-left: -10px; }
  .me-membership.is-member .me-membership-main strong { font-size: 20px; }
  .me-membership-cta { padding-inline: 12px; gap: 8px; }
  .me-identity-copy strong { font-size: 15px; }
}
</style>
