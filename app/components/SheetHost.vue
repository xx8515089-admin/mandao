<script setup lang="ts">
import { languageOptions, type Locale } from '~/locales/messages'
import { apiMessage, apiId } from '~/utils/api'
import { useComicRepository } from '~/services/comics'
import type { Comic } from '~/types/comic'

const { sheet: requestedSheet, stack, openSheet, closeSheet, backSheet } = useSheet()
// Preserve the outgoing panel while AppSheet plays its closing animation.
const sheet = ref(requestedSheet.value)
watch(requestedSheet, (value) => {
  if (value) sheet.value = value
})
function clearClosedSheet() {
  if (!requestedSheet.value) sheet.value = undefined
}
const { t, locale, setLocale } = useLocale()
const { appearance, setAppearance, automaticUnlock, toggleUnlock } = useAccountPreferences()
const { dark, wide } = useReaderPreferences()
const { profile, save } = useProfile()
const route = useRoute()
const titles = {
  'login': 'Hi!',
  'email': 'Sign in with email',
  'register': 'Create account',
  'reset': 'Reset password',
  'language': 'Language',
  'appearance': 'Appearance',
  'premium': 'Premium membership',
  'coins': 'Get Coins',
  'checkout': 'Order summary',
  'feedback': 'Feedback',
  'category': 'Category',
  'profile': 'Edit profile',
  'chapters': 'Chapters',
  'reader-settings': 'Reading settings',
  'share': 'Share comic',
  'rating': 'Rate this comic',
}
const title = computed(() => (sheet.value ? t(titles[sheet.value]) : ''))
const email = ref('')
const rating = ref(0)
const password = ref('')
const message = ref('')
const nickname = ref('')
const bio = ref('')
const color = ref('#ff7043')
const colors = [
  { value: '#ff7043', label: 'Orange' },
  { value: '#a58aff', label: 'Purple' },
  { value: '#64c4a4', label: 'Green' },
  { value: '#64a9ed', label: 'Blue' },
]
const reversed = ref(false)
const chapterComic = ref<Comic | null>(null)
const chapterLoading = ref(false)
const chapterError = ref(false)
const repo = useComicRepository()
const comicPreview = useComicPreview()
let chapterRequest = 0
async function loadChapters() {
  const request = ++chapterRequest
  chapterLoading.value = true
  chapterError.value = false
  chapterComic.value = null
  try {
    const result = await repo.get(String(route.params.slug || ''))
    if (request === chapterRequest) {
      chapterComic.value = result || null
      chapterError.value = !result
    }
  }
  catch {
    if (request === chapterRequest) chapterError.value = true
  }
  finally {
    if (request === chapterRequest) chapterLoading.value = false
  }
}
const chapters = computed(() => {
  const entries = (chapterComic.value?.chapterList || []).map((chapter, index) => ({ ...chapter, position: index + 1 }))
  return reversed.value ? entries.reverse() : entries
})
const shareUrl = computed(() =>
  import.meta.client ? `${window.location.origin}${route.path}` : '',
)
function chooseLanguage(value: Locale) {
  setLocale(value)
  backSheet()
}
function chooseAppearance(value: string) {
  setAppearance(value)
  backSheet()
}

function resetProfileForm() {
  nickname.value = profile.value.nickname
  bio.value = profile.value.bio
  color.value = profile.value.color
}
watch(profile, () => {
  if (sheet.value === 'profile') resetProfileForm()
})
watch(
  sheet,
  (value) => {
    message.value = ''
    if (!value) {
      password.value = ''
      email.value = ''
      chapterRequest++
    }
    if (value === 'profile') {
      resetProfileForm()
    }
    if (value === 'chapters') loadChapters()
  },
  { immediate: true },
)
const api = useApi()
const { login, loggedIn, logout } = useAccount()
const busy = ref(false)
const verifyCode = ref('')
const codeCooldown = ref(false)
let codeTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(codeTimer))
async function authSubmit() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    if (sheet.value === 'reset') {
      await api('/api/user/resetEmailPassword', { method: 'POST', body: { email: email.value.trim(), code: verifyCode.value, password: password.value } })
      await logout()
      message.value = 'Password reset. Please sign in again.'
      openSheet('email')
    }
    else {
      await login(email.value, password.value)
      closeSheet()
    }
  }
  catch (error) {
    message.value = apiMessage(error)
  }
  finally {
    busy.value = false
    password.value = ''
  }
}
async function sendCode() {
  if (busy.value || codeCooldown.value || !email.value.trim()) return
  busy.value = true
  try {
    await api('/api/user/sendVerifyCode', { method: 'POST', body: { email: email.value.trim() } })
    message.value = 'Verification code sent. Check your email.'
    codeCooldown.value = true
    codeTimer = setTimeout(() => {
      codeCooldown.value = false
    }, 60000)
  }
  catch (error) {
    message.value = apiMessage(error)
  }
  finally {
    busy.value = false
  }
}
function unavailableProvider() {
  message.value = 'This sign-in provider is not configured. Please use email.'
}
async function submitRating() {
  if (!loggedIn.value) {
    openSheet('login')
    return
  }
  if (!rating.value || busy.value || !route.params.slug) return
  busy.value = true
  try {
    const result = await api<boolean>('/api/comics/comment/save', { method: 'POST', body: { comicsId: apiId(String(route.params.slug)), score: rating.value } })
    if (!result.data) throw new Error('Rating was not saved. Please try again.')
    await refreshNuxtData(`comic-${comicPreview.context.value}-${route.params.slug}`)
    message.value = 'Rating saved.'
  }
  catch (error) {
    message.value = apiMessage(error)
  }
  finally {
    busy.value = false
  }
}
function saveProfile() {
  if (!nickname.value.trim()) {
    message.value = 'Enter a display name.'
    return
  }
  message.value = save(nickname.value, bio.value, color.value)
    ? 'Profile saved on this device.'
    : 'Changes apply to this session. Device storage is unavailable.'
}
async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    message.value = 'Link copied.'
  }
  catch {
    message.value = 'Copy the link below to share this comic.'
  }
}
</script>

<template>
  <AppSheet
    :open="Boolean(requestedSheet)"
    :content-key="sheet"
    :title="title"
    :back="stack.length > 1"
    :tall="['email', 'register', 'reset', 'chapters'].includes(sheet || '')"
    :centered="sheet === 'rating'"
    :title-in-content="sheet === 'login'"
    @close="closeSheet"
    @closed="clearClosedSheet"
    @back="backSheet"
  >
    <template v-if="sheet === 'login'">
      <div class="auth-welcome">
        <div class="auth-art">
          <img
            src="/images/login-character.png"
            alt=""
            aria-hidden="true"
            width="1024"
            height="1536"
          >
        </div>
        <h3>{{ t('Hi!') }}</h3>
        <p>{{ t('Create an account or sign in to discover your next favorite story.') }}</p>
      </div>
      <div class="provider-list">
        <button @click="openSheet('email')">
          <img
            src="/icons/login-email.svg"
            alt=""
            aria-hidden="true"
            class="provider-icon"
            width="20"
            height="20"
          >
          <span class="provider-label">{{ t('Continue with Email') }}</span>
        </button>
        <button @click="unavailableProvider">
          <img
            src="/icons/login-google.svg"
            alt=""
            aria-hidden="true"
            class="provider-icon"
            width="20"
            height="20"
          >
          <span class="provider-label">{{ t('Continue with Google') }}</span>
        </button>
        <button @click="unavailableProvider">
          <img
            src="/icons/login-facebook.svg"
            alt=""
            aria-hidden="true"
            class="provider-icon"
            width="20"
            height="20"
          >
          <span class="provider-label">{{ t('Continue with Facebook') }}</span>
        </button>
      </div>
      <p class="auth-legal">
        <NuxtLink to="/account/terms">{{ t('Terms of Service') }}</NuxtLink> ·
        <NuxtLink to="/account/privacy">{{ t('Privacy Policy') }}</NuxtLink>
      </p>
    </template>
    <form
      v-else-if="sheet === 'email' || sheet === 'register' || sheet === 'reset'"
      class="sheet-form"
      @submit.prevent="authSubmit"
    >
      <p>
        {{
          t(
            sheet === 'reset'
              ? 'Enter your email to reset your password.'
              : 'Enter your email to continue.',
          )
        }}
      </p>
      <label for="auth-email">{{ t('Email') }}</label><input
        id="auth-email"
        v-model="email"
        type="email"
        required
        autocomplete="email"
        :placeholder="t('Enter Email')"
      >
      <template v-if="sheet === 'reset'">
        <label for="auth-code">{{ t('Verification code') }}</label><input
          id="auth-code"
          v-model="verifyCode"
          required
          inputmode="numeric"
          pattern="[0-9]{6}"
          maxlength="6"
          autocomplete="one-time-code"
        ><button
          class="button outline"
          type="button"
          :disabled="busy || codeCooldown"
          @click="sendCode"
        >
          {{ t(codeCooldown ? 'Wait 60 seconds' : 'Send verification code') }}
        </button>
      </template>
      <template v-if="['email', 'register', 'reset'].includes(sheet || '')">
        <label for="auth-password">{{ t('Password') }}</label><input
          id="auth-password"
          v-model="password"
          type="password"
          required
          :minlength="sheet === 'reset' ? 8 : 1"
          :autocomplete="sheet === 'register' ? 'new-password' : 'current-password'"
          :placeholder="t(sheet === 'reset' ? 'At least 8 characters' : 'Password')"
        >
      </template>

      <button
        class="button primary sheet-primary"
        type="submit"
        :disabled="busy"
      >
        {{
          t(
            sheet === 'reset'
              ? 'Reset password'
              : sheet === 'register'
                ? 'Create account'
                : 'Sign in',
          )
        }}
      </button>
      <div
        v-if="sheet === 'email'"
        class="auth-links"
      >
        <button
          type="button"
          @click="openSheet('register')"
        >
          {{ t('Create account') }}
        </button><button
          type="button"
          @click="openSheet('reset')"
        >
          {{ t('Forgot password?') }}
        </button>
      </div>
    </form>
    <div
      v-else-if="sheet === 'language'"
      class="sheet-options"
      role="group"
      :aria-label="t('Language')"
    >
      <button
        v-for="item in languageOptions"
        :key="item.value"
        :aria-pressed="locale === item.value"
        @click="chooseLanguage(item.value)"
      >
        <span>{{ item.label }}</span><AppIcon
          v-if="locale === item.value"
          name="Check"
        />
      </button>
    </div>
    <div
      v-else-if="sheet === 'appearance'"
      class="sheet-options"
      role="group"
      :aria-label="t('Appearance')"
    >
      <button
        v-for="item in ['dark', 'light', 'system']"
        :key="item"
        :aria-pressed="appearance === item"
        @click="chooseAppearance(item)"
      >
        <span>{{ t(item === 'dark' ? 'Dark' : item === 'light' ? 'Light' : 'System') }}</span><AppIcon
          v-if="appearance === item"
          name="Check"
        />
      </button>
    </div>
    <PurchasePanel
      v-else-if="sheet === 'premium'"
      kind="member"
    />
    <PurchasePanel
      v-else-if="sheet === 'coins' || sheet === 'checkout'"
      kind="coin"
    />
    <FeedbackForm v-else-if="sheet === 'feedback' || sheet === 'category'" />
    <form
      v-else-if="sheet === 'profile'"
      class="sheet-form"
      @submit.prevent="saveProfile"
    >
      <label for="sheet-nickname">{{ t('Display name') }}</label><input
        id="sheet-nickname"
        v-model="nickname"
        maxlength="20"
        required
        autocomplete="nickname"
      ><label for="sheet-bio">{{ t('Bio') }}</label><textarea
        id="sheet-bio"
        v-model="bio"
        rows="3"
        maxlength="80"
      />
      <fieldset class="avatar-colors">
        <legend>{{ t('Avatar color') }}</legend>
        <label
          v-for="item in colors"
          :key="item.value"
          :style="{ '--avatar-color': item.value }"
        ><input
          v-model="color"
          type="radio"
          name="sheet-avatar"
          :value="item.value"
          :aria-label="t(item.label)"
        ><span><AppIcon
          v-if="color === item.value"
          name="Check"
          :size="18"
        /></span></label>
      </fieldset>
      <button class="button primary sheet-primary">
        {{ t('Save changes') }}
      </button>
    </form>
    <template v-else-if="sheet === 'chapters'">
      <p
        v-if="chapterLoading"
        role="status"
      >
        {{ t('Loading comics…') }}
      </p>
      <div
        v-else-if="chapterError"
        class="empty-state"
      >
        <p>{{ t('Unable to load comics') }}</p>
        <button
          class="button primary"
          @click="loadChapters"
        >
          {{ t('Try again') }}
        </button>
      </div>
      <template v-else-if="chapterComic">
        <div class="chapter-sheet-toolbar">
          <span>{{ chapterComic.title }}</span><button
            class="text-link"
            :aria-pressed="reversed"
            @click="reversed = !reversed"
          >
            {{ t(reversed ? 'Newest first' : 'Oldest first')
            }}<AppIcon
              name="SlidersHorizontal"
              :size="16"
            />
          </button>
        </div>
        <div class="episode-list">
          <NuxtLink
            v-for="chapter in chapters"
            :key="chapter.id"
            :to="`/read/${chapterComic.id}/${chapter.position}`"
            class="episode-card"
            :class="{ visited: String(chapter.position) === route.params.chapter }"
            :aria-current="String(chapter.position) === route.params.chapter ? 'page' : undefined"
          >
            <ComicArt
              :cover="repo.isMock ? chapterComic.cover : -1"
              :url="chapter.coverUrl"
              :title="chapter.title || `${t('Ch.')} ${chapter.number}`"
            />
            <div class="episode-copy">
              <span class="episode-number">{{ t('Ch.') }} {{ chapter.number }}</span>
              <h3>{{ chapter.title || `${t('Ch.')} ${chapter.number}` }}</h3>
            </div>
            <AppIcon
              v-if="!chapter.readable"
              name="Lock"
              :size="15"
            />
          </NuxtLink>
        </div>
        <p v-if="!chapters.length">
          {{ t('Chapters coming soon') }}
        </p>
      </template>
    </template>
    <div
      v-else-if="sheet === 'reader-settings'"
      class="sheet-options"
    >
      <button
        :aria-pressed="!dark"
        @click="dark = !dark"
      >
        <span>{{ t(dark ? 'Switch to light mode' : 'Switch to dark mode') }}</span><AppIcon :name="dark ? 'Sun' : 'Moon'" />
      </button><button
        :aria-pressed="wide"
        @click="wide = !wide"
      >
        <span>{{ t(wide ? 'Standard reading width' : 'Wider reading view') }}</span><AppIcon name="BookOpen" />
      </button><button
        role="switch"
        :aria-checked="automaticUnlock"
        @click="toggleUnlock"
      >
        <span>{{ t('Automatic unlock') }}</span><AppIcon :name="automaticUnlock ? 'Check' : 'Lock'" />
      </button><button @click="openSheet('language')">
        <span>{{ t('Language') }}</span><AppIcon name="ChevronRight" />
      </button>
    </div>
    <div
      v-else-if="sheet === 'share'"
      class="sheet-form"
    >
      <label for="share-url">{{ t('Comic link') }}</label><input
        id="share-url"
        :value="shareUrl"
        readonly
      ><button
        class="button primary sheet-primary"
        @click="copyLink"
      >
        {{ t('Copy link') }}
      </button>
    </div>
    <div
      v-else-if="sheet === 'rating'"
      class="rating-sheet"
    >
      <p>{{ t('Your rating') }}</p>
      <div
        class="rating-stars"
        role="group"
        :aria-label="t('Your rating')"
      >
        <button
          v-for="star in 5"
          :key="star"
          :aria-label="String(star)"
          :aria-pressed="rating === star"
          :class="{ selected: star <= rating }"
          @click="rating = star"
        >
          <AppIcon
            name="Star"
            :size="36"
          />
        </button>
      </div>
      <button
        class="button primary sheet-primary"
        :disabled="busy || !rating"
        @click="submitRating"
      >
        {{ t(loggedIn ? 'Submit rating' : 'Sign in') }}
      </button>
    </div>
    <p
      v-if="message"
      class="sheet-message"
      role="status"
    >
      {{ t(message) }}
    </p>
  </AppSheet>
</template>
