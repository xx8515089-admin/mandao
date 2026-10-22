<script setup lang="ts">
import { apiMessage } from '~/utils/api'
import { validAuthEmail } from '~/utils/emailAuth'

const { t } = useLocale()
const { user, loggedIn, logout, deleteAccount, refresh, balance } = useAccount()
const { openSheet } = useSheet()
const api = useApi()
const email = ref('')
const code = ref('')
const busy = ref(false)
const message = ref('')
const pageMessage = ref('')
const panel = ref<'email' | 'delete' | 'signout'>('email')
const panelTitle = computed(() => panel.value === 'email' ? 'Email verification' : panel.value === 'signout' ? 'Are you sure you want to sign out?' : 'Delete account')
const panelOpen = ref(false)
const cooldown = ref(0)
const emailVerified = computed(() => [user.value?.bindEmail, user.value?.verifyEmail].some(value => value && validAuthEmail(value)))
const formId = useId()
let timer: ReturnType<typeof setInterval> | undefined
onBeforeUnmount(() => clearInterval(timer))
function openPanel(value: 'email' | 'delete' | 'signout') {
  if (busy.value) return
  if (!loggedIn.value) return openSheet('login')
  panel.value = value
  message.value = ''
  pageMessage.value = ''
  if (value === 'email') {
    email.value = [user.value?.bindEmail, user.value?.verifyEmail, user.value?.email].find(value => value && validAuthEmail(value)) || ''
    code.value = ''
  }
  panelOpen.value = true
}
function closePanel() {
  if (!busy.value) panelOpen.value = false
}
async function sendCode() {
  if (busy.value || cooldown.value || !validAuthEmail(email.value)) return
  busy.value = true
  message.value = ''
  try {
    const result = await api<boolean>('/api/user/sendVerifyCode', { method: 'POST', body: { email: email.value.trim() } })
    if (result.data !== true) throw new Error('The verification code could not be sent. Please try again.')
    const deadline = Date.now() + 60000
    cooldown.value = 60
    clearInterval(timer)
    timer = setInterval(() => {
      cooldown.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      if (!cooldown.value) clearInterval(timer)
    }, 1000)
    message.value = 'Verification code sent. Check your email.'
  }
  catch (cause) {
    message.value = apiMessage(cause)
  }
  finally {
    busy.value = false
  }
}
async function bind() {
  if (busy.value || !validAuthEmail(email.value) || !/^\d{6}$/.test(code.value.trim())) return
  busy.value = true
  message.value = ''
  try {
    const result = await api<boolean>('/api/user/bindEmail', { method: 'POST', body: { verifyEmail: email.value.trim(), code: code.value.trim() } })
    if (result.data !== true) throw new Error('Your email could not be verified. Please try again.')
    await refresh()
    await balance()
    pageMessage.value = 'Email verified.'
    code.value = ''
    panelOpen.value = false
  }
  catch (cause) {
    message.value = apiMessage(cause)
  }
  finally {
    busy.value = false
  }
}
async function signOut() {
  if (busy.value || !loggedIn.value || !panelOpen.value || panel.value !== 'signout') return
  busy.value = true
  message.value = ''
  try {
    await logout()
  }
  catch (cause) {
    message.value = apiMessage(cause)
  }
  finally {
    busy.value = false
  }
}
async function confirmDeletion() {
  if (busy.value || !loggedIn.value || !panelOpen.value || panel.value !== 'delete') return
  busy.value = true
  message.value = ''
  try {
    await deleteAccount()
  }
  catch (cause) { message.value = apiMessage(cause) }
  finally { busy.value = false }
}
</script>

<template>
  <section
    class="account-settings"
    :aria-label="t('Account management')"
  >
    <div class="account-settings-menu">
      <button
        class="account-settings-row"
        :disabled="busy"
        @click="openPanel('email')"
      >
        <span>{{ t('Email verification') }}</span>
        <small
          v-if="emailVerified"
          class="account-email-verified"
        >{{ t('Verified') }}</small>
        <span
          v-else
          class="account-email-reward"
          :aria-label="`100 ${t('Coins')}`"
        >
          <img
            src="/illustrations/coin-balance.webp"
            alt=""
            width="19"
            height="19"
          ><b>100</b>
        </span>
        <AppIcon
          name="ChevronRight"
          :size="18"
        />
      </button>
      <button
        class="account-settings-row"
        :disabled="busy"
        @click="openPanel('signout')"
      >
        <span>{{ t('Sign out') }}</span><AppIcon
          name="ChevronRight"
          :size="18"
        />
      </button>
      <button
        class="account-settings-row"
        :disabled="busy"
        @click="openPanel('delete')"
      >
        <span>{{ t('Delete account') }}</span><AppIcon
          name="ChevronRight"
          :size="18"
        />
      </button>
    </div>
    <p
      v-if="pageMessage"
      class="account-settings-message"
      role="status"
    >
      {{ t(pageMessage) }}
    </p>

    <ClientOnly>
      <AppSheet
        :open="panelOpen"
        :title="t(panelTitle)"
        :centered="panel === 'signout'"
        :title-in-content="panel === 'signout'"
        :hide-close="panel === 'signout'"
        :content-key="panel"
        @close="closePanel"
      >
        <form
          v-if="panel === 'email'"
          class="sheet-form account-email-form"
          @submit.prevent="bind"
        >
          <p>{{ t('Verify your email to secure your account.') }}</p>
          <label
            class="account-email-field"
            :for="`${formId}-email`"
          >{{ t('Email') }}</label>
          <input
            :id="`${formId}-email`"
            v-model="email"
            type="email"
            required
            maxlength="254"
            autocomplete="email"
            :placeholder="t('Enter Email')"
            :disabled="busy"
            @input="code = ''"
          >
          <label
            class="account-email-field"
            :for="`${formId}-code`"
          >{{ t('Verification code') }}</label>
          <div class="verification-code-field">
            <input
              :id="`${formId}-code`"
              v-model="code"
              required
              inputmode="numeric"
              maxlength="6"
              pattern="[0-9]{6}"
              autocomplete="one-time-code"
              :placeholder="t('Verification code')"
              :disabled="busy"
            >
            <button
              type="button"
              :disabled="busy || cooldown > 0 || !validAuthEmail(email)"
              :aria-label="cooldown ? t('Resend code in {seconds}s').replace('{seconds}', String(cooldown)) : t('Send verification code')"
              @click="sendCode"
            >
              {{ cooldown ? `${cooldown}s` : t('Send code') }}
            </button>
          </div>
          <button
            class="button primary sheet-primary"
            type="submit"
            :disabled="busy || !validAuthEmail(email) || !/^\d{6}$/.test(code.trim())"
          >
            {{ t(busy ? 'Please wait…' : 'Verify email') }}
          </button>
          <p
            v-if="message"
            role="status"
          >
            {{ t(message) }}
          </p>
        </form>
        <div
          v-else-if="panel === 'signout'"
          class="account-signout-confirmation"
          :aria-busy="busy"
        >
          <img
            class="account-signout-art"
            src="/illustrations/signout-reader.webp"
            alt=""
            width="200"
            height="140"
          >
          <p
            class="account-signout-question"
            aria-hidden="true"
          >
            {{ t('Are you sure you want to sign out?') }}
          </p>
          <div class="account-signout-actions">
            <button
              class="button account-signout-yes"
              :disabled="busy"
              @click="signOut"
            >
              {{ t(busy ? 'Please wait…' : 'Yes') }}
            </button>
            <button
              class="button primary"
              :disabled="busy"
              @click="closePanel"
            >
              {{ t('No') }}
            </button>
          </div>
          <p
            v-if="message"
            class="account-signout-error"
            role="alert"
          >
            {{ t(message) }}
          </p>
        </div>
        <div
          v-else
          class="account-delete-confirmation"
        >
          <p>{{ t('Are you sure you want to delete your account? This cannot be undone.') }}</p>
          <button
            class="button primary"
            :disabled="busy"
            @click="confirmDeletion"
          >
            {{ t(busy ? 'Please wait…' : 'Delete account') }}
          </button>
          <button
            class="button outline"
            :disabled="busy"
            @click="closePanel"
          >
            {{ t('Cancel') }}
          </button>
          <p
            v-if="message"
            role="alert"
          >
            {{ t(message) }}
          </p>
        </div>
      </AppSheet>
    </ClientOnly>
  </section>
</template>

<style scoped>
.account-settings { padding: 0 16px 24px; }
.account-settings-menu { display: grid; }
.account-settings-row { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 50px; padding: 9px 0; text-align: left; font-size: 13px; line-height: 1.5; }
.account-settings-row > span:first-child { flex: 1; }
.account-settings-row > svg { flex-shrink: 0; }
.account-settings-row:hover { color: var(--orange); }
.account-email-reward { display: inline-flex; align-items: center; gap: 4px; padding: 5px 8px; border-radius: 30px; background: var(--raised); color: var(--ink); }
.account-email-reward img { object-fit: contain; }
.account-email-reward b { font-size: 13px; font-weight: 600; }
.account-email-verified { color: var(--muted); font-size: 11px; }
.account-settings-message { margin-top: 14px; color: var(--muted); font-size: 12px; }
.account-email-form { gap: 12px; }
.account-email-form .account-email-field { display: block; margin-top: 8px; }
.account-signout-confirmation { display: grid; gap: 24px; }
.account-signout-art { display: block; width: 200px; max-width: 75%; height: 140px; margin: -16px auto 0; object-fit: contain; }
.account-signout-question { font-size: 21px; font-weight: 600; line-height: 1.3; letter-spacing: -.5px; }
.account-signout-actions { display: grid; grid-template-columns: minmax(80px, 1fr) minmax(0, 2.2fr); gap: 14px; }
.account-signout-actions .button { min-width: 0; min-height: 44px; padding: 10px 14px; border-radius: 28px; font-size: 14px; }
.account-signout-yes { background: var(--paper); color: var(--ink); }
.account-signout-error { color: var(--muted); font-size: 12px; line-height: 1.6; }
.account-delete-confirmation { display: grid; gap: 12px; }
.account-delete-confirmation p { margin-bottom: 8px; font-size: 13px; color: var(--muted); line-height: 1.8; }
.account-delete-confirmation .button { width: 100%; min-height: 48px; }
</style>
