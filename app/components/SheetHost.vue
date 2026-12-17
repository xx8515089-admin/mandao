<script setup lang="ts">
import { loginFields } from '~~/shared/entryAttribution'
import { languageOptions, type Locale } from '~/locales/messages'
import { apiMessage, apiId } from '~/utils/api'
import { loginChapterTarget, loginReturnTo, readerUnlockComic, unlockChapterPosition } from '~/utils/sheets'
import { paymentChapter, type PaymentChapter } from '~/utils/paymentContinuation'
import { emailAuthStage, validAuthEmail, validateAuthPassword, type EmailAuthStage, type UserExistVO } from '~/utils/emailAuth'

const { sheet: requestedSheet, stack, openSheet, closeSheet, backSheet, leaveReaderPurchase } = useSheet()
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
const chapterLogin = shallowRef<{ comicId: string, position: number }>()
watch([requestedSheet, () => route.path], () => {
  chapterLogin.value = undefined
})
const { isMember } = useAccount()
const { confirmationRequired } = useSessionBinding()
const memberUnlock = computed(() => requestedSheet.value === 'unlock' && isMember.value)
watch([memberUnlock, () => route.params.slug, () => route.query.unlockChapter], ([redirect]) => {
  if (!redirect) return
  if (confirmationRequired.value) {
    closeSheet()
    return
  }
  const position = unlockChapterPosition(route.query.unlockChapter)
  if (position && route.params.slug) void navigateTo(`/read/${route.params.slug}/${position}`, { replace: true })
  else closeSheet()
}, { immediate: true })
const unlockTarget = shallowRef<{ comicId: string, position?: number }>()
const unlockBusy = ref(false)
const rechargeBusy = ref(false)
const rechargeKind = ref<'coin' | 'member'>('coin')
const rechargeTabs = ref(false)
const rechargeChapter = shallowRef<PaymentChapter>()
const isRechargeSheet = computed(() => ['coins', 'premium', 'checkout'].includes(sheet.value || ''))
watch(requestedSheet, (panel) => {
  if (panel && ['coins', 'premium', 'checkout'].includes(panel)) {
    rechargeKind.value = panel === 'premium' ? 'member' : 'coin'
    rechargeTabs.value = route.query.rechargeTabs === '1'
    rechargeChapter.value = paymentChapter({
      comicId: route.query.rechargeComic, chapterId: route.query.rechargeChapter,
      position: unlockChapterPosition(route.query.rechargePosition),
    })
  }
  else rechargeBusy.value = false
}, { immediate: true })
watch([requestedSheet, () => route.params.slug, () => route.query.unlockChapter], ([panel]) => {
  if (panel === 'unlock') {
    unlockTarget.value = { comicId: String(route.params.slug || ''), position: unlockChapterPosition(route.query.unlockChapter) }
  }
  else unlockBusy.value = false
}, { immediate: true })
function dismissSheet() {
  if (!requestedSheet.value || unlockBusy.value || rechargeBusy.value) return
  const unlockComic = stack.value.includes('unlock') && readerUnlockComic(route.path, unlockChapterPosition(route.query.unlockChapter))
  const rechargeComic = readerUnlockComic(route.path, unlockChapterPosition(route.query.rechargePosition))
  if (unlockComic) return leaveReaderPurchase(unlockComic)
  if (rechargeComic && route.query.rechargeComic === rechargeComic && stack.value.some(panel => ['coins', 'premium', 'checkout'].includes(panel))) {
    return leaveReaderPurchase(rechargeComic)
  }
  closeSheet()
}
const titles = {
  'login': 'Hi!',
  'email': 'Sign in with email',
  'register': 'Create account',
  'reset': 'Reset password',
  'language': 'Language',
  'appearance': 'Appearance',
  'premium': 'Recharge',
  'coins': 'Recharge',
  'checkout': 'Recharge',
  'feedback': 'Feedback',
  'category': 'Category',
  'profile': 'Edit profile',
  'chapters': 'Chapters',
  'unlock': 'Unlock and read',
  'reader-settings': 'Reading settings',
  'share': 'Share comic',
  'rating': 'Rate this comic',
  'comments': 'Comments',
}
const isAuthSheet = computed(() => ['email', 'register', 'reset'].includes(sheet.value || ''))
const authStage = ref<EmailAuthStage>('email')
const title = computed(() => isAuthSheet.value
  ? t(authStage.value === 'reset' ? 'Reset password' : authStage.value === 'register' ? 'Create account' : 'Sign in with email')
  : (sheet.value ? t(titles[sheet.value]) : ''))
const email = ref('')
const rating = ref(0)
const password = ref('')
const passwordVisible = ref(false)
watch(authStage, () => {
  passwordVisible.value = false
}, { flush: 'sync' })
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
const comicPreview = useComicPreview()
const shareUrl = computed(() =>
  import.meta.client ? `${window.location.origin}${route.path}` : '',
)
async function chooseLanguage(value: Locale) {
  if (await setLocale(value) && requestedSheet.value === 'language') backSheet()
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
    }
    if (value === 'profile') {
      resetProfileForm()
    }
  },
  { immediate: true },
)
const api = useApi()
const { login, loggedIn } = useAccount()
const { currentAttribution } = useNuxtApp().$entry
const formAttribution = shallowRef(loginFields(currentAttribution()))
watch(requestedSheet, (panel) => {
  if (panel === 'email' || panel === 'register') formAttribution.value = loginFields(currentAttribution())
})
const busy = ref(false)
const authBusy = ref(false)
const verifyCode = ref('')
const codeDeadlines = new Map<string, number>()
const codeCooldown = ref(0)
let codeTimer: ReturnType<typeof setInterval> | undefined
let authRun = 0
function updateCodeCooldown() {
  codeCooldown.value = Math.max(0, Math.ceil(((codeDeadlines.get(email.value.trim()) || 0) - Date.now()) / 1000))
  if (!codeCooldown.value) clearInterval(codeTimer)
}
function trackCodeCooldown() {
  clearInterval(codeTimer)
  updateCodeCooldown()
  if (codeCooldown.value) codeTimer = setInterval(updateCodeCooldown, 1000)
}
function resetAuthStage() {
  authRun++
  authBusy.value = false
  password.value = ''
  passwordVisible.value = false
  verifyCode.value = ''
  message.value = ''
  authStage.value = requestedSheet.value === 'reset' ? 'reset' : 'email'
  clearInterval(codeTimer)
  if (['email', 'register', 'reset'].includes(requestedSheet.value || '')) trackCodeCooldown()
}
watch(requestedSheet, () => resetAuthStage(), { immediate: true, flush: 'sync' })
watch(email, () => resetAuthStage(), { flush: 'sync' })
onBeforeUnmount(() => {
  authRun++
  clearInterval(codeTimer)
})
function authBack() {
  if (unlockBusy.value || rechargeBusy.value) return
  if (isAuthSheet.value && authStage.value !== 'email' && sheet.value !== 'reset') resetAuthStage()
  else backSheet()
}
function forgotPassword() {
  password.value = ''
  verifyCode.value = ''
  message.value = ''
  authStage.value = 'reset'
}
async function completeLogin() {
  if (!loggedIn.value || chapterLogin.value) return
  const destination = loginReturnTo(route.query.loginReturnTo)
  if (loggedIn.value && destination) {
    await navigateTo(destination, { replace: true })
    return
  }
  const chapter = loginChapterTarget(route.path, route.query.loginChapter
    ?? (stack.value.includes('unlock') ? route.query.unlockChapter : undefined))
  if (chapter) {
    // Keep auth open while resolving the signed-in account's chapter access.
    // Its continuation replaces auth with unlock/recharge or enters the reader.
    chapterLogin.value = chapter
    return
  }
  const returnIndex = stack.value.findLastIndex(item => item === 'comments' || item === 'unlock')
  if (returnIndex >= 0) {
    await navigateTo({ path: route.path, query: { ...route.query, sheet: stack.value.slice(0, returnIndex + 1).join('.') } }, { replace: true })
  }
  else closeSheet()
}
async function authSubmit() {
  if (authBusy.value) return
  const address = email.value.trim()
  if (!validAuthEmail(address)) {
    message.value = 'Please enter a valid email address.'
    return
  }
  const run = ++authRun
  authBusy.value = true
  message.value = ''
  try {
    if (authStage.value === 'email') {
      const result = await api<UserExistVO>('/api/user/queryExist', { method: 'POST', body: { email: address } })
      if (run !== authRun) return
      authStage.value = emailAuthStage(result.data)
      return
    }
    validateAuthPassword(password.value)
    if (authStage.value === 'reset') {
      if (!/^\d{6}$/.test(verifyCode.value.trim())) throw new Error('Enter the 6-digit verification code.')
      const result = await api<boolean>('/api/user/resetEmailPassword', { method: 'POST', body: { email: address, code: verifyCode.value.trim(), password: password.value } })
      if (run !== authRun) return
      if (result.data !== true) throw new Error('Password could not be reset. Please try again.')
      // Once reset succeeds, a failed login must retry login, not reuse a consumed code.
      authStage.value = 'login'
      verifyCode.value = ''
    }
    await login(address, password.value, formAttribution.value)
    if (run === authRun) await completeLogin()
  }
  catch (error) {
    if (run === authRun) message.value = apiMessage(error)
  }
  finally {
    if (run === authRun) authBusy.value = false
  }
}
async function sendCode() {
  if (authBusy.value || codeCooldown.value) return
  const address = email.value.trim()
  if (!validAuthEmail(address)) {
    message.value = 'Please enter a valid email address.'
    return
  }
  const run = ++authRun
  authBusy.value = true
  message.value = ''
  try {
    await api('/api/user/sendVerifyCode', { method: 'POST', body: { email: address } })
    codeDeadlines.set(address, Date.now() + 60000)
    if (run !== authRun) return
    message.value = 'Verification code sent. Check your email.'
    trackCodeCooldown()
  }
  catch (error) {
    if (run === authRun) message.value = apiMessage(error)
  }
  finally {
    if (run === authRun) authBusy.value = false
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
    :recharge="isRechargeSheet"
    :open="Boolean(requestedSheet) && !memberUnlock"
    :content-key="sheet"
    :title="title"
    :back="stack.length > 1 || (isAuthSheet && authStage !== 'email' && sheet !== 'reset')"
    :tall="!chapterLogin && ['email', 'register', 'reset', 'chapters', 'comments'].includes(sheet || '')"
    :centered="sheet === 'rating'"
    :title-in-content="sheet === 'login' && !chapterLogin"
    :hide-close="unlockBusy || rechargeBusy"
    @close="dismissSheet"
    @closed="clearClosedSheet"
    @back="authBack"
  >
    <SessionChangeNotice inline />
    <LazyChapterLoginContinuation
      v-if="chapterLogin"
      :key="`${chapterLogin.comicId}-${chapterLogin.position}`"
      :comic-id="chapterLogin.comicId"
      :position="chapterLogin.position"
      @signed-out="chapterLogin = undefined"
    />
    <template v-else-if="sheet === 'login'">
      <div class="auth-welcome">
        <div class="auth-art">
          <img
            src="/images/login-character.webp"
            alt=""
            aria-hidden="true"
            width="400"
            height="600"
            decoding="async"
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
        <LazyGoogleSignInButton
          :active="requestedSheet === 'login'"
          @success="completeLogin"
        />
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
            authStage === 'reset'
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
        maxlength="254"
        :disabled="authBusy"
        :placeholder="t('Enter Email')"
      >
      <template v-if="authStage !== 'email'">
        <label for="auth-password">{{ t('Password') }}</label>
        <div class="auth-password-field">
          <input
            id="auth-password"
            v-model="password"
            :type="passwordVisible ? 'text' : 'password'"
            required
            autocapitalize="off"
            spellcheck="false"
            :minlength="authStage === 'reset' ? 8 : 1"
            :disabled="authBusy"
            :autocomplete="authStage === 'register' || authStage === 'reset' ? 'new-password' : 'current-password'"
            :placeholder="t(authStage === 'reset' ? 'At least 8 characters' : 'Password')"
          >
          <button
            type="button"
            :disabled="authBusy"
            :aria-label="t(passwordVisible ? 'Hide password' : 'Show password')"
            aria-controls="auth-password"
            @click="passwordVisible = !passwordVisible"
          >
            <AppIcon
              :name="passwordVisible ? 'EyeOff' : 'Eye'"
              :size="19"
            />
          </button>
        </div>
      </template>
      <template v-if="authStage === 'reset'">
        <label for="auth-code">{{ t('Verification code') }}</label>
        <div class="verification-code-field">
          <input
            id="auth-code"
            v-model="verifyCode"
            required
            inputmode="numeric"
            pattern="[0-9]{6}"
            maxlength="6"
            autocomplete="one-time-code"
            :placeholder="t('Verification code')"
            :disabled="authBusy"
          >
          <button
            type="button"
            :disabled="authBusy || codeCooldown > 0 || !validAuthEmail(email)"
            :aria-label="codeCooldown ? t('Resend code in {seconds}s').replace('{seconds}', String(codeCooldown)) : t('Send verification code')"
            @click="sendCode"
          >
            {{ codeCooldown ? `${codeCooldown}s` : t('Send code') }}
          </button>
        </div>
      </template>

      <button
        class="button primary sheet-primary"
        type="submit"
        :disabled="authBusy"
      >
        {{
          t(
            authBusy ? 'Please wait…'
            : authStage === 'email' ? 'Continue'
              : authStage === 'reset' ? 'Reset password and sign in'
                : authStage === 'register' ? 'Create account and sign in' : 'Sign in',
          )
        }}
      </button>
      <div
        v-if="authStage === 'login'"
        class="auth-links"
      >
        <button
          type="button"
          :disabled="authBusy"
          @click="forgotPassword"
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
    <LazyRechargePanel
      v-else-if="isRechargeSheet"
      v-model:kind="rechargeKind"
      :show-tabs="rechargeTabs"
      :resume-chapter="rechargeChapter"
      sticky
      @busy="rechargeBusy = $event"
    />
    <LazyChapterUnlockPanel
      v-else-if="sheet === 'unlock' && !isMember && unlockTarget?.comicId"
      :key="`${unlockTarget.comicId}-${unlockTarget.position}`"
      :comic-id="unlockTarget.comicId"
      :position="unlockTarget.position"
      @busy="unlockBusy = $event"
    />
    <LazyFeedbackForm
      v-else-if="sheet === 'feedback' || sheet === 'category'"
      :order-id="typeof route.query.feedbackOrderId === 'string' ? route.query.feedbackOrderId : undefined"
    />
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
    <LazyComicComments
      v-else-if="sheet === 'comments' && route.params.slug"
      :key="String(route.params.slug)"
      :comic-id="String(route.params.slug)"
    />
    <LazyReaderChapterList
      v-else-if="sheet === 'chapters'"
      :key="String(route.params.slug || '')"
    />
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
