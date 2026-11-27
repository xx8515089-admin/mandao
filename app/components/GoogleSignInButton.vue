<script setup lang="ts">
import { loginFields } from '~~/shared/entryAttribution'
import { loadGoogleIdentity, type GoogleTokenClient } from '~/utils/googleIdentity'
import { apiMessage } from '~/utils/api'

const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ success: [] }>()
const { t } = useLocale()
const config = useRuntimeConfig()
const { loginGoogle } = useAccount()
const formAttribution = loginFields(useNuxtApp().$entry.currentAttribution())
const pending = ref(true)
const submitting = ref(false)
const error = ref('')
let generation = 0
let tokenClient: GoogleTokenClient | undefined

async function prepare() {
  const run = ++generation
  tokenClient = undefined
  pending.value = true
  submitting.value = false
  error.value = ''
  try {
    if (!config.public.googleClientId) throw new Error('Google sign-in is not configured.')
    const [sdk, { nonce }] = await Promise.all([
      loadGoogleIdentity(),
      $fetch<{ nonce: string }>('/api/auth/google/challenge', { method: 'POST', retry: 0, timeout: 12000 }),
    ])
    if (run !== generation || !props.active) return
    tokenClient = sdk.initTokenClient({
      client_id: config.public.googleClientId,
      scope: 'openid email profile',
      include_granted_scopes: false,
      callback: async (response) => {
        if (run !== generation || !props.active) return
        try {
          if (response.error === 'access_denied') return
          if (response.error || !response.access_token) throw new Error('Google sign-in failed. Please try again.')
          await loginGoogle(response.access_token, nonce, formAttribution)
          if (run === generation && props.active) emit('success')
        }
        catch (cause) {
          if (run === generation) error.value = apiMessage(cause)
        }
        finally {
          if (run === generation) submitting.value = false
        }
      },
      error_callback: ({ type }) => {
        if (run !== generation) return
        submitting.value = false
        if (type !== 'popup_closed') error.value = 'Google sign-in failed. Please try again.'
      },
    })
  }
  catch (cause) {
    if (run === generation) error.value = apiMessage(cause)
  }
  finally {
    if (run === generation) pending.value = false
  }
}

function signIn() {
  if (pending.value || submitting.value) return
  if (!tokenClient || error.value) {
    void prepare()
    return
  }
  error.value = ''
  submitting.value = true
  try {
    // Keep this synchronous with the click so browsers allow the popup.
    tokenClient.requestAccessToken({ prompt: 'select_account' })
  }
  catch {
    submitting.value = false
    error.value = 'Google sign-in failed. Please try again.'
  }
}

onMounted(prepare)
watch(() => props.active, (active) => {
  if (active) void prepare()
  else {
    generation++
    tokenClient = undefined
    submitting.value = false
  }
})
onBeforeUnmount(() => {
  generation++
})
</script>

<template>
  <div class="google-sign-in">
    <button
      type="button"
      :disabled="pending || submitting"
      :aria-busy="pending || submitting"
      @click="signIn"
    >
      <span
        v-if="pending || submitting"
        class="provider-spinner"
        aria-hidden="true"
      />
      <img
        v-else
        src="/icons/login-google.svg"
        alt=""
        aria-hidden="true"
        class="provider-icon"
        width="20"
        height="20"
      >
      <span class="provider-label">{{ t(error ? 'Try Google again' : 'Continue with Google') }}</span>
    </button>
    <p
      v-if="error"
      role="alert"
    >
      {{ t(error) }}
    </p>
  </div>
</template>

<style scoped>
.google-sign-in { min-width: 0; }
.google-sign-in p { margin: 8px 0 0; color: var(--muted); font-size: 12px; line-height: 1.6; }
.provider-spinner { width: 20px; height: 20px; border: 2px solid var(--line); border-top-color: var(--orange); border-radius: 50%; animation: google-loading 0.8s linear infinite; }
@keyframes google-loading { to { transform: rotate(360deg); } }
</style>
