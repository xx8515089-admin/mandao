<script setup lang="ts">
import { LIBRARY_KEY } from '~/utils/library'

const { t, localeTag } = useLocale()
const { init: initAccount } = useAccount()
await initAccount()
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
useHead({ htmlAttrs: { lang: localeTag }, titleTemplate: title => t(title || 'MANDO') })
useHead({ meta: [{ name: 'theme-color', content: computed(() => theme.value === 'dark' ? '#121315' : '#faf9f6') }] })
if (!import.meta.dev) useHead({ link: [{ rel: 'manifest', href: '/manifest.webmanifest' }] })

const route = useRoute()
const { sheet } = useSheet()
// Load the overlay tree on first use, then keep it mounted for closing animations.
const sheetHostLoaded = ref(Boolean(sheet.value))
watch(sheet, (value) => {
  if (value) sheetHostLoaded.value = true
})

const { sync } = useLibrary()
function syncLibrary(event: StorageEvent) {
  if (event.key === LIBRARY_KEY || event.key === null) sync()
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
    <main
      id="main"
      tabindex="-1"
    >
      <NuxtPage :keepalive="{ include: ['HomePage', 'AccountPage'] }" />
    </main>
    <nav
      v-if="hasMainNav"
      class="app-nav"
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
  </div>
  <ClientOnly><LazySheetHost v-if="sheetHostLoaded" /></ClientOnly>
  <ClientOnly><SessionChangeNotice /></ClientOnly>
</template>
