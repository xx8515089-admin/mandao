<script setup lang="ts">
import type { PaymentChapter } from '~/utils/paymentContinuation'

defineProps<{ showTabs?: boolean, sticky?: boolean, resumeChapter?: PaymentChapter }>()
const kind = defineModel<'member' | 'coin'>('kind', { required: true })
const emit = defineEmits<{ busy: [value: boolean] }>()
const { t } = useLocale()
const panelId = useId()
const busy = ref(false)
const memberTab = ref<HTMLButtonElement>()
const coinTab = ref<HTMLButtonElement>()
function setBusy(value: boolean) {
  busy.value = value
  emit('busy', value)
}
async function selectKind(value: 'member' | 'coin') {
  if (busy.value || kind.value === value) return
  kind.value = value
  await nextTick()
}
async function switchTab(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const next = event.key === 'Home' ? 'member' : event.key === 'End' ? 'coin' : kind.value === 'member' ? 'coin' : 'member'
  await selectKind(next)
  if (!busy.value) (next === 'member' ? memberTab : coinTab).value?.focus()
}
</script>

<template>
  <div class="recharge-panel">
    <div
      v-if="showTabs"
      class="recharge-tabs"
      role="tablist"
      :aria-label="t('Recharge')"
      @keydown="switchTab"
    >
      <button
        :id="`${panelId}-member`"
        ref="memberTab"
        role="tab"
        :aria-controls="`${panelId}-products`"
        :aria-selected="kind === 'member'"
        :tabindex="kind === 'member' ? 0 : -1"
        :disabled="busy"
        @click="selectKind('member')"
      >
        {{ t('Premium membership') }}
      </button>
      <button
        :id="`${panelId}-coin`"
        ref="coinTab"
        role="tab"
        :aria-controls="`${panelId}-products`"
        :aria-selected="kind === 'coin'"
        :tabindex="kind === 'coin' ? 0 : -1"
        :disabled="busy"
        @click="selectKind('coin')"
      >
        {{ t('Coins') }}
      </button>
    </div>
    <section
      :id="`${panelId}-products`"
      :role="showTabs ? 'tabpanel' : 'region'"
      :aria-labelledby="showTabs ? `${panelId}-${kind}` : undefined"
      :aria-label="showTabs ? undefined : t(kind === 'member' ? 'Choose a plan' : 'Choose a pack')"
    >
      <div
        class="recharge-intro"
        :class="{ 'is-coins': kind === 'coin' }"
      >
        <div class="recharge-intro-copy">
          <span class="recharge-eyebrow">{{ kind === 'member' ? 'ManDao PLUS' : 'ManDao COINS' }}</span>
          <h2>{{ t(kind === 'member' ? 'Your stories. Fewer limits.' : 'More chapters. More possibilities.') }}</h2>
          <p>{{ t(kind === 'member' ? 'Choose a plan' : 'Choose a pack') }}</p>
        </div>
        <span
          class="recharge-intro-art"
          aria-hidden="true"
        >
          <AppIcon
            name="Sparkles"
            :size="17"
          />
          <img
            :src="kind === 'member' ? '/illustrations/premium-reading.webp' : '/illustrations/coin-balance.webp'"
            width="128"
            height="128"
            alt=""
            decoding="async"
          >
          <span class="recharge-art-dot" />
        </span>
      </div>
      <PurchasePanel
        :kind="kind"
        :resume-chapter="resumeChapter"
        :sticky="sticky"
        @busy="setBusy"
      />
    </section>
  </div>
</template>

<style scoped>
.recharge-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 4px; margin: 20px 0 2px; border-radius: 999px; background: var(--surface); }
.recharge-tabs button { min-height: 38px; padding: 5px 8px; border-radius: 999px; font-size: 15px; font-weight: 500; line-height: 1.25; color: var(--ink); }
.recharge-tabs button[aria-selected='true'] { background: var(--ink); color: var(--paper); font-weight: 600; }
.recharge-intro { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 116px; align-items: center; gap: 8px; padding: 22px 3px 24px; isolation: isolate; }
.recharge-intro-copy { min-width: 0; }
.recharge-eyebrow { display: block; margin-bottom: 7px; font-size: 9px; font-weight: 600; letter-spacing: 2px; color: var(--orange); }
.recharge-intro h2 { max-width: 250px; font-size: 23px; font-weight: 600; line-height: 1.25; letter-spacing: -.7px; }
.recharge-intro p { margin-top: 8px; color: var(--muted); font-size: 11px; }
.recharge-intro-art { position: relative; display: grid; place-items: center; height: 116px; }
.recharge-intro-art::before { content: ''; position: absolute; z-index: -1; inset: -10px; background: radial-gradient(ellipse, #ffac6630, transparent 70%); }
.recharge-intro-art img { width: 128px; max-width: none; height: 128px; object-fit: contain; transform: rotate(-7deg); }
.recharge-intro-art > svg { position: absolute; right: 1px; top: 4px; color: #efc881; }
.recharge-art-dot { position: absolute; width: 4px; height: 4px; left: 0; bottom: 23px; border-radius: 50%; background: #efc881; }
.is-coins .recharge-intro-art img { width: 100px; height: 100px; transform: rotate(-10deg); }
@media (max-width: 360px) {
  .recharge-tabs button { font-size: 13px; }
  .recharge-intro { grid-template-columns: minmax(0, 1fr) 88px; gap: 4px; padding-block: 22px; }
  .recharge-intro h2 { font-size: 20px; }
  .recharge-intro-art { height: 94px; }
  .recharge-intro-art img { width: 100px; height: 100px; }
  .is-coins .recharge-intro-art img { width: 80px; height: 80px; }
}
</style>
