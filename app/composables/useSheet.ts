import { parseSheets, type SheetName } from '~/utils/sheets'

export function useSheet() {
  const route = useRoute()
  const router = useRouter()
  const origin = useState<string | null>('sheet-origin', () => null)
  const stack = computed(() => parseSheets(route.query.sheet))
  const sheet = computed(() => stack.value.at(-1))
  function openSheet(name: SheetName) {
    if (sheet.value === name || stack.value.length >= 8) return
    const nested = stack.value.length > 0
    if (!nested) origin.value = route.fullPath
    return navigateTo(
      { path: route.path, query: { ...route.query, sheet: [...stack.value, name].join('.') } },
      { replace: nested },
    )
  }
  function closeSheet() {
    if (import.meta.client && origin.value && window.history.state?.back === origin.value) {
      router.back()
    }
    else {
      const { sheet: _, ...query } = route.query
      return navigateTo({ path: route.path, query }, { replace: true })
    }
  }
  function backSheet() {
    if (stack.value.length < 2) return closeSheet()
    return navigateTo(
      { path: route.path, query: { ...route.query, sheet: stack.value.slice(0, -1).join('.') } },
      { replace: true },
    )
  }
  return { sheet, stack, openSheet, closeSheet, backSheet }
}
