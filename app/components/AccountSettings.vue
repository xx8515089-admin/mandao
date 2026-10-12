<script setup lang="ts">
import { apiMessage } from '~/utils/api'

const { t } = useLocale()
const { user, loggedIn, logout, refresh, balance } = useAccount()
const { openSheet } = useSheet()
const api = useApi()
const email = ref('')
const code = ref('')
const busy = ref(false)
const message = ref('')
const cooldown = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))
async function sendCode() {
  if (busy.value || cooldown.value || !email.value) return
  busy.value = true
  try {
    await api('/api/user/sendVerifyCode', { method: 'POST', body: { email: email.value.trim() } })
    cooldown.value = true
    timer = setTimeout(() => {
      cooldown.value = false
    }, 60000)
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
  if (busy.value) return
  busy.value = true
  try {
    await api('/api/user/bindEmail', { method: 'POST', body: { verifyEmail: email.value.trim(), code: code.value } })
    await refresh()
    await balance()
    message.value = 'Email connected.'
    code.value = ''
  }
  catch (cause) {
    message.value = apiMessage(cause)
  }
  finally {
    busy.value = false
  }
}
async function signOut() {
  if (busy.value) return
  busy.value = true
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
</script>

<template>
  <section class="account-panel settings-details">
    <h2>{{ t('Profile & security') }}</h2>
    <dl><div><dt>{{ t('Display name') }}</dt><dd>{{ user?.nickname || '—' }}</dd></div><div><dt>{{ t('Email') }}</dt><dd>{{ user?.bindEmail || user?.verifyEmail || user?.email || '—' }}</dd></div><div><dt>{{ t('Sign-in method') }}</dt><dd>{{ user?.type || t('Guest profile') }}</dd></div></dl>
    <button
      v-if="!loggedIn"
      class="button primary"
      @click="openSheet('login')"
    >
      {{ t('Sign in') }}
    </button>
    <template v-else>
      <form
        class="sheet-form"
        @submit.prevent="bind"
      >
        <label>{{ t('Connect email') }}<input
          v-model="email"
          required
          type="email"
          maxlength="254"
          autocomplete="email"
        ></label>
        <button
          type="button"
          class="button outline"
          :disabled="busy || cooldown"
          @click="sendCode"
        >
          {{ t(cooldown ? 'Wait 60 seconds' : 'Send verification code') }}
        </button>
        <label>{{ t('Verification code') }}<input
          v-model="code"
          required
          inputmode="numeric"
          maxlength="6"
          pattern="[0-9]{6}"
          autocomplete="one-time-code"
        ></label>
        <button
          class="button primary"
          :disabled="busy"
        >
          {{ t('Connect email') }}
        </button>
      </form>
      <button
        class="button outline"
        @click="openSheet('reset')"
      >
        {{ t('Change password') }}
      </button>
      <button
        class="button outline"
        :disabled="busy"
        @click="signOut"
      >
        {{ t('Sign out') }}
      </button>
    </template>
    <p
      v-if="message"
      role="status"
    >
      {{ t(message) }}
    </p>
  </section>
</template>
