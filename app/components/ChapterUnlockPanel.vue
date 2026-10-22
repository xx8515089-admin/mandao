<script setup lang="ts">
import { apiCode, apiMessage } from '~/utils/api'
import { chapterPurchaseValues } from '~/utils/chapterPurchase'
import type { PaymentChapter } from '~/utils/paymentContinuation'

const props = defineProps<{ comicId: string, position?: number }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const { t, date, localeTag } = useLocale()
const { user, loggedIn, isMember, balance: refreshBalance, revision } = useAccount()
const { automaticUnlock, toggleUnlock } = useAccountPreferences()
const { confirmationRequired } = useSessionBinding()
const { openSheet, closeSheet } = useSheet()
const route = useRoute()
const { purchase } = useChapterPurchase()
const { prepareChapter } = usePayment()
const { data: comic, ensure, context } = useReaderComic(props.comicId)
const selected = computed(() => props.position ? comic.value?.chapterList?.[props.position - 1] : undefined)
const chapterTitle = computed(() => {
  const title = selected.value?.title.trim()
  return !title || title === String(selected.value?.number) ? comic.value?.title : title
})
const loading = ref(!selected.value)
const loadFailed = ref(false)
const buying = ref(false)
watch(buying, value => emit('busy', value), { flush: 'sync' })
const purchased = ref(false)
const message = ref('')
const values = computed(() => chapterPurchaseValues(selected.value?.coins, user.value?.balance))
const amount = (value: number) => new Intl.NumberFormat(localeTag.value).format(value)
const switchId = useId()
let generation = 0
let active = true
onBeforeUnmount(() => {
  active = false
  generation++
})

async function loadChapter() {
  const run = ++generation
  message.value = ''
  loading.value = true
  loadFailed.value = false
  purchased.value = false
  try {
    if (!props.position) throw new Error('Chapter unavailable')
    if (!loggedIn.value) return
    await ensure()
    if (!active || run !== generation) return
    if (!selected.value) throw new Error('Chapter unavailable')
    if (values.value.price === null) throw new Error('Unable to load the chapter price. Please try again.')
  }
  catch (cause) {
    if (active && run === generation) {
      loadFailed.value = true
      message.value = apiMessage(cause)
    }
  }
  finally {
    if (active && run === generation) loading.value = false
  }
}
watch(context, loadChapter, { immediate: true })

async function readPurchased(current: () => boolean = () => active) {
  const target = `/read/${props.comicId}/${props.position}`
  if (route.path === target) {
    await refreshNuxtData(`chapter-${context.value}-${props.comicId}-${props.position}`)
    if (current()) closeSheet()
  }
  else await navigateTo(target, { replace: true })
}
async function confirm() {
  if (buying.value) return
  confirmationRequired.value = false
  const origin = route.fullPath
  const account = revision.value
  const current = (cause?: unknown) => active && route.fullPath === origin
    && (revision.value === account || (apiCode(cause) === -401 && !loggedIn.value))
  if (!loggedIn.value) {
    openSheet('login', { chapter: props.position })
    return
  }
  if (isMember.value) return readPurchased(current)
  if (loading.value || loadFailed.value || !selected.value || values.value.price === null) return
  if (purchased.value || selected.value.readable || values.value.price === 0) return readPurchased(current)
  buying.value = true
  message.value = ''
  let target: PaymentChapter | undefined
  try {
    await ensure()
    if (!current() || !selected.value) return
    const entry = selected.value
    if (isMember.value || entry.readable || entry.coins === 0) return await readPurchased(current)
    target = { comicId: props.comicId, chapterId: entry.id, position: props.position! }
    const result = await purchase(target)
    if (!current()) return
    purchased.value = true
    if (result.individuallyPurchased) entry.readable = true
    if (result.chapter) prepareChapter(target, result.chapter)
    // Refresh the wallet in the background; opening the reader needs only chapter images.
    if (result.individuallyPurchased) void refreshBalance().catch(() => {})
    await readPurchased(current)
  }
  catch (cause) {
    if (!current(cause)) return
    message.value = apiMessage(cause)
    if (apiCode(cause) === -102 && target) {
      void refreshBalance().catch(() => {})
      openSheet('premium', { showRechargeTabs: false, resumeChapter: target })
    }
    if (apiCode(cause) === -401) openSheet('login', { chapter: props.position })
  }
  finally { buying.value = false }
}
</script>

<template>
  <div
    class="chapter-unlock-panel"
    :aria-busy="loading || buying"
  >
    <div class="unlock-chapter-card">
      <ComicArt
        v-if="comic && selected"
        :cover="comic.cover"
        :url="selected.coverUrl || comic.coverUrl"
        :title="selected.title || comic.title"
      />
      <span
        v-else
        class="unlock-skeleton unlock-cover-placeholder"
        aria-hidden="true"
      />
      <div class="unlock-chapter-copy">
        <template v-if="selected">
          <span class="unlock-chapter-number">{{ t(`Ch. ${selected.number}`) }}</span>
          <h4>{{ chapterTitle }}</h4>
          <time
            v-if="selected.date"
            :datetime="selected.date"
          >{{ date(selected.date) }}</time>
        </template>
        <template v-else>
          <span class="unlock-skeleton unlock-line" /><span class="unlock-skeleton unlock-line-short" />
        </template>
      </div>
      <div
        class="unlock-price"
        :aria-label="values.price !== null ? `${amount(values.price)} ${t('Coins')}` : t('Loading')"
      >
        <span
          v-if="loading"
          class="unlock-skeleton unlock-price-placeholder"
          aria-hidden="true"
        />
        <template v-else>
          <img
            src="/illustrations/coin-balance.webp"
            width="24"
            height="24"
            alt=""
          ><strong>{{ values.price !== null ? amount(values.price) : '—' }}</strong>
        </template>
      </div>
    </div>
    <div class="unlock-preferences">
      <div class="unlock-balance">
        <span>{{ t('Coin balance') }}</span>
        <strong><img
          src="/illustrations/coin-balance.webp"
          width="18"
          height="18"
          alt=""
        >{{ values.balance !== null ? amount(values.balance) : '—' }}<span class="sr-only">{{ t('Coins') }}</span></strong>
      </div>
      <div class="unlock-automatic">
        <span :id="switchId">{{ t('Automatic unlock') }}</span>
        <button
          class="setting-switch"
          role="switch"
          :aria-checked="automaticUnlock"
          :aria-labelledby="switchId"
          :disabled="buying"
          @click="toggleUnlock"
        >
          <span />
        </button>
      </div>
    </div>
    <div
      v-if="message"
      class="unlock-error"
      role="alert"
    >
      <span>{{ t(message) }}</span>
      <button
        v-if="(loadFailed || values.price === null) && loggedIn"
        class="text-link"
        :disabled="loading || buying"
        @click="loadChapter"
      >
        {{ t('Try again') }}
      </button>
    </div>
    <button
      class="button primary unlock-confirm"
      :disabled="buying || (loggedIn && (loading || loadFailed || values.price === null))"
      @click="confirm"
    >
      <span>{{ t(!loggedIn ? 'Sign in' : buying ? 'Unlocking…' : purchased ? 'Continue reading' : 'Buy chapter') }}</span><AppIcon
        name="ArrowRight"
        :size="18"
      />
    </button>
  </div>
</template>

<style scoped>
.chapter-unlock-panel { display: grid; gap: 16px; }
.unlock-chapter-card { display: flex; align-items: center; gap: 12px; padding: 11px; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); }
.unlock-chapter-card :deep(.comic-art), .unlock-cover-placeholder { width: 48px; height: 60px; border-radius: 8px; flex-shrink: 0; }
.unlock-chapter-copy { flex: 1; min-width: 0; }
.unlock-chapter-number { color: var(--orange); font-size: 10px; }
.unlock-chapter-copy h4 { margin-top: 3px; font-size: 13px; font-weight: 500; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.unlock-chapter-copy time { display: block; margin-top: 5px; color: var(--muted); font-size: 10px; }
.unlock-price { display: flex; align-items: center; gap: 4px; flex-shrink: 0; font-variant-numeric: tabular-nums; }
.unlock-price img { width: 22px; height: 22px; object-fit: contain; }
.unlock-price strong { font-size: 18px; font-weight: 600; }
.unlock-preferences { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 3px 1px; min-height: 36px; }
.unlock-balance { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.unlock-balance > span { color: var(--muted); font-size: 11px; }
.unlock-balance strong { display: flex; align-items: center; gap: 4px; font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums; }
.unlock-balance img { object-fit: contain; }
.unlock-automatic { display: flex; align-items: center; justify-content: flex-end; gap: 10px; max-width: 58%; }
.unlock-automatic > span { max-width: 110px; font-size: 11px; color: var(--muted); line-height: 1.5; }
.unlock-automatic .setting-switch { flex-shrink: 0; }
.unlock-confirm { width: 100%; min-height: 50px; border-radius: 14px; font-size: 14px; gap: 12px; }
.unlock-error { font-size: 11px; line-height: 1.6; color: var(--muted); }
.unlock-error { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.unlock-error button { flex-shrink: 0; min-height: 32px; }
.unlock-skeleton { display: block; border-radius: 5px; background: var(--raised); animation: unlock-pulse 1.4s ease-in-out infinite; }
.unlock-line { height: 12px; width: 90%; margin-bottom: 10px; }
.unlock-line-short { height: 10px; width: 55%; }
.unlock-price-placeholder { width: 45px; height: 22px; }
@keyframes unlock-pulse { 50% { opacity: .4; } }
@media (prefers-reduced-motion: reduce) { .unlock-skeleton { animation: none; } }
@media (max-width: 360px) {
  .unlock-chapter-card { gap: 9px; padding: 10px; }
  .unlock-price strong { font-size: 16px; }
}
</style>
