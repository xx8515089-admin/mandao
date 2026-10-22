<script setup lang="ts">
import { apiMessage } from '~/utils/api'
import { feedbackEmail, feedbackPayload } from '~/utils/feedback'

const props = defineProps<{ orderId?: string }>()
const { t } = useLocale()
const { user } = useAccount()
const api = useApi()
const content = ref('')
const email = ref(feedbackEmail(user.value))
const emailEdited = ref(false)
watch(() => feedbackEmail(user.value), (value) => {
  if (!emailEdited.value) email.value = value
})
const pending = ref(false)
const message = ref('')
async function submit() {
  if (pending.value) return
  message.value = ''
  try {
    const body = feedbackPayload(email.value, content.value, props.orderId)
    pending.value = true
    const result = await api<boolean>('/api/feedback', { method: 'POST', body })
    if (result.data !== true) throw new Error('Feedback could not be sent. Please try again.')
    content.value = ''
    message.value = 'Feedback sent.'
  }
  catch (error) { message.value = apiMessage(error) }
  finally { pending.value = false }
}
</script>

<template>
  <form
    class="sheet-form feedback-form"
    @submit.prevent="submit"
  >
    <label class="feedback-field">
      <span>{{ t('Email') }}</span>
      <input
        v-model="email"
        type="email"
        maxlength="254"
        autocomplete="email"
        required
        :disabled="pending"
        :placeholder="t('Enter Email')"
        @input="emailEdited = true"
      >
    </label>
    <label class="feedback-field">
      <span>{{ t('Message') }}</span>
      <textarea
        v-model="content"
        rows="5"
        maxlength="2000"
        required
        :disabled="pending"
        :placeholder="t('What happened, or what would you like to see?')"
      />
    </label>
    <button
      class="button primary"
      type="submit"
      :disabled="pending"
    >
      {{ t(pending ? 'Sending…' : 'Send feedback') }}
    </button>
    <p
      v-if="message"
      role="status"
    >
      {{ t(message) }}
    </p>
  </form>
</template>

<style scoped>
.feedback-form { gap: 18px; }
.feedback-form .feedback-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.feedback-field :is(input, textarea) { display: block; width: 100%; min-width: 0; min-height: 48px; margin: 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--raised); color: var(--ink); font-size: 16px; line-height: 1.5; }
.feedback-field :is(input, textarea)::placeholder { color: var(--muted); opacity: .75; }
.feedback-field textarea { min-height: 148px; resize: vertical; }
.feedback-form > .button { width: 100%; min-height: 46px; margin-top: 2px; }
</style>
