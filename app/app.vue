<script setup lang="ts">
import { LIBRARY_KEY } from '~/utils/library'

const { t, localeTag } = useLocale()
const { init: initAccount } = useAccount()
const { initialized } = useSessionBinding()
const accountReady = ref(initialized.value)
usePaymentReturn(accountReady)
if (import.meta.server) {
  await initAccount()
  accountReady.value = true
}
else if (!accountReady.value) {
  onMounted(async () => {
    try {
      await initAccount()
    }
    finally { accountReady.value = true }
  })
}
const { appearance } = useAccountPreferences()
const systemDark = ref(true)
let colorScheme: MediaQueryList | undefined
function updateColorScheme() {
  systemDark.value = colorScheme?.matches ?? true
}
onMounted(() => {
  colorScheme = window.matchMedia('(prefers-color-scheme: dark)')
  updateColorScheme()
  colorScheme.addEventListener('change', updateColorScheme)
})
onBeforeUnmount(() => colorScheme?.removeEventListener('change', updateColorScheme))
const theme = computed(() =>
  appearance.value === 'system' ? (systemDark.value ? 'dark' : 'light') : appearance.value,
)
useHead({ htmlAttrs: { 'data-theme': theme } })
useHead({ htmlAttrs: { lang: localeTag }, titleTemplate: title => t(title || 'Discover') })
useHead({ meta: [{ name: 'theme-color', content: computed(() => theme.value === 'dark' ? '#121315' : '#faf9f6') }] })
if (!import.meta.dev) useHead({ link: [{ rel: 'manifest', href: '/manifest.webmanifest' }] })

const route = useRoute()
// Keep personal pages and chapter permissions behind session initialization.
// Public discovery can load in parallel with a slow account/profile request.
const pageReady = computed(() => accountReady.value || ['/', '/language', '/about', '/search', '/genres', '/explore', '/featured', '/community'].includes(route.path))
const { sheet } = useSheet()
// Load the overlay tree on first use, then keep it mounted for closing animations.
const sheetHostLoaded = ref(Boolean(sheet.value))
watch(sheet, (value) => {
  if (value) sheetHostLoaded.value = true
})

const { sync, historyKey } = useLibrary()
watch(historyKey, key => sync(key), { flush: 'sync' })
function syncLibrary(event: StorageEvent) {
  if (event.key === LIBRARY_KEY || event.key === historyKey.value || event.key === null) sync()
}
onMounted(() => window.addEventListener('storage', syncLibrary))
onBeforeUnmount(() => window.removeEventListener('storage', syncLibrary))
const isReader = computed(() => route.path.startsWith('/read/'))
const hasMainNav = computed(() =>
  [
    '/',
    '/me',
    '/account',
    '/featured',
    '/community',
    '/bookshelf',
    '/label',
    '/genres',
    '/explore',
  ].includes(route.path),
)
</script>

<template>
  <NuxtLoadingIndicator color="#ff4b22" />
  <a
    class="skip-link"
    href="#main"
  >{{ t('Skip to content') }}</a>
  <div
    class="site-shell app-shell"
    :class="{ 'reading-shell': isReader, 'with-navigation': hasMainNav }"
  >
    <nav
      v-if="!isReader"
      class="app-nav"
      :class="{ 'desktop-only-nav': !hasMainNav }"
      :aria-label="t('Main navigation')"
    >
      <NuxtLink
        to="/"
        :aria-label="t('Discover')"
        :class="{ active: ['/', '/featured', '/community'].includes(route.path) }"
      ><AppIcon name="Compass" /><span>{{ t('Discover') }}</span></NuxtLink>
      <NuxtLink
        to="/genres"
        :aria-label="t('Genres')"
        :class="{ active: ['/genres', '/explore'].includes(route.path) }"
      ><AppIcon name="Grid2X2" /><span>{{ t('Genres') }}</span></NuxtLink>
      <NuxtLink
        to="/bookshelf"
        :aria-label="t('Library')"
        :class="{ active: ['/bookshelf', '/label', '/history'].includes(route.path) }"
      ><AppIcon name="BookOpen" /><span>{{ t('Library') }}</span></NuxtLink>
      <NuxtLink
        to="/me"
        :aria-label="t('Me')"
        :class="{
          active:
            route.path.startsWith('/account')
            || ['/me', '/recharge', '/language'].includes(route.path),
        }"
      ><AppIcon name="UserRound" /><span>{{ t('Me') }}</span></NuxtLink>
    </nav>
    <main
      id="main"
      tabindex="-1"
    >
      <NuxtPage
        v-if="pageReady"
        :keepalive="{ include: ['HomePage', 'AccountPage'] }"
      />
      <ApiState
        v-else
        pending
      />
    </main>
    <SiteCopyright />
  </div>
  <ClientOnly><LazySheetHost v-if="sheetHostLoaded" /></ClientOnly>
  <ClientOnly><SessionChangeNotice /></ClientOnly>
</template>
