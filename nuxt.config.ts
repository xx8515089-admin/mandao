export default defineNuxtConfig({
  modules: ['@nuxt/eslint'],
  devtools: { enabled: false },
  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      title: 'MANDO — Your next great read',
      htmlAttrs: { lang: 'en-US' },
      meta: [
        {
          name: 'description',
          content: 'Discover comics, save your favorites, and pick up where you left off on MANDO.',
        },
        { name: 'theme-color', content: '#121215' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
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
    packageName: '',
    channelId: '',
    public: { apiBase: '/api/backend', useMock: false },
  },
  compatibilityDate: '2025-11-01',
  typescript: { strict: true },
  eslint: {
    config: {
      stylistic: { indent: 2, quotes: 'single', semi: false },
    },
  },
})
