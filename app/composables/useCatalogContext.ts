// Home recommendations and genres depend on language, not the signed-in account.
// Chapter access and personal data continue to use the account-aware context.
export function useCatalogContext() {
  const config = useRuntimeConfig()
  const { locale } = useLocale()
  return computed(() => JSON.stringify([config.public.apiBase, String(config.public.useMock) === 'true', locale.value]))
}
