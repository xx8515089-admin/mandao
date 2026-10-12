<script setup lang="ts">
import { apiMessage } from '~/utils/api'

const { t } = useLocale()
const { user } = useAccount()
const api = useApi()
const category = ref('Reading issue')
const content = ref('')
const email = ref(user.value?.email || '')
const pending = ref(false)
const message = ref('')
async function submit() {
  if (pending.value || !content.value.trim()) return
  pending.value = true
  message.value = ''
  try {
    await api('/api/feedback', { method: 'POST', body: { content: `[${category.value}] ${content.value.trim()}`, email: email.value.trim() || undefined } })
    content.value = ''
    message.value = 'Feedback sent.'
  }
  catch (error) { message.value = apiMessage(error) }
  finally { pending.value = false }
}
</script>

<template>
  <form
    class="sheet-form"
    @submit.prevent="submit"
  >
    <label>{{ t('Category') }}<select v-model="category"><option
      v-for="item in ['Reading issue', 'Payment issue', 'Suggestion', 'Other']"
      :key="item"
    >{{ item }}</option></select></label>
    <label>{{ t('Email') }}<input
      v-model="email"
      type="email"
      maxlength="254"
      autocomplete="email"
    ></label>
    <label>{{ t('Message') }}<textarea
      v-model="content"
      rows="6"
      maxlength="2000"
      required
      :placeholder="t('What happened, or what would you like to see?')"
    /></label>
    <button
      class="button primary"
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
