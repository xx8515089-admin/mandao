// Public catalogues vary by language and content preference.
// Chapter access and personal data continue to use the account-aware context.
export function useCatalogContext() {
  const config = useRuntimeConfig()
  const { locale } = useLocale()
  const { $nsfwEnabled, $entry } = useNuxtApp()
  return computed(() => JSON.stringify([config.public.apiBase, String(config.public.useMock) === 'true', locale.value, $nsfwEnabled.value === true, $entry.effectiveChannel.value]))
}
