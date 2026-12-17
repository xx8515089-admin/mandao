export default defineNuxtPlugin({
  name: 'locale',
  enforce: 'pre',
  async setup() {
    const appLocale = createAppLocale()
    await appLocale.prepare()
    return { provide: { appLocale } }
  },
})
