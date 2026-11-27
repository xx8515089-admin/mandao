export default defineNuxtPlugin({
  name: 'locale',
  enforce: 'pre',
  setup: () => ({ provide: { appLocale: createAppLocale() } }),
})
