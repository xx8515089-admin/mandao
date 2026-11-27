export default defineNuxtConfig({
  modules: ['@nuxt/eslint'],
  // Dev renders the shell immediately instead of waiting for SSR/API requests.
  // Production server builds retain SSR; static releases already use the SPA path.
  $development: { ssr: false },
  ssr: process.env.NUXT_STATIC_BUILD !== 'true',
  devtools: { enabled: false },
  app: {
    // Async routes and cached pages must not wait for an outgoing DOM node.
    pageTransition: false,
    head: {
      title: 'MANDO — Your next great read',
      htmlAttrs: { lang: 'en-US' },
      style: [
        { key: 'app-canvas', textContent: 'html{background-color:#08090b}body{margin:0}', tagPriority: 'critical' },
      ],
      meta: [
        {
          name: 'description',
          content: 'Discover comics, save your favorites, and pick up where you left off on MANDO.',
        },
        { name: 'theme-color', content: '#121315' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'MANDO' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
      ],
    },
  },
  css: [
    '@fontsource/poppins/latin-400.css',
    '@fontsource/poppins/latin-500.css',
    '@fontsource/poppins/latin-600.css',
    '@fontsource/poppins/latin-700.css',
    '~/assets/css/foundation.css',
    '~/assets/css/catalog.css',
    '~/assets/css/panels.css',
    '~/assets/css/account-pages.css',
    '~/assets/css/reader.css',
    '~/assets/css/motion.css',
  ],
  runtimeConfig: {
    backendBase: '',
    backendEncryptionKey: '',
    backendEncryptionIv: '',
    packageName: '',
    channelId: '',
    public: {
      apiBase: '/api/backend',
      useMock: false,
      googleClientId: '310390262402-8oi5qq9qr7ouui2ujco127if3oi4iknt.apps.googleusercontent.com',
    },
  },
  compatibilityDate: '2025-11-01',
  nitro: { preset: 'node-server' },
  vite: {
    optimizeDeps: {
      // Scan only the icons we import, before the first page discovers them.
      entries: ['./components/AppIcon.vue'],
    },
  },
  typescript: { strict: true },
  eslint: {
    config: {
      stylistic: { indent: 2, quotes: 'single', semi: false },
    },
  },
})
