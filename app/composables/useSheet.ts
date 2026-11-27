import { loginReturnTo, parseSheets, readerPurchaseBackSteps, readerUnlockComic, sheetAfterLogin, type SheetName } from '~/utils/sheets'
import type { PaymentChapter } from '~/utils/paymentContinuation'

export function useSheet() {
  const route = useRoute()
  const router = useRouter()
  const origin = useState<string | null>('sheet-origin', () => null)
  const stack = computed(() => parseSheets(route.query.sheet))
  const sheet = computed(() => stack.value.at(-1))
  function openSheet(name: SheetName, options?: { orderId?: string, returnTo?: string, chapter?: number, showRechargeTabs?: boolean, resumeChapter?: PaymentChapter, replaceAuth?: boolean }) {
    if (!options?.replaceAuth && (sheet.value === name || stack.value.length >= 8)) return
    const nested = stack.value.length > 0
    const nextStack = options?.replaceAuth ? sheetAfterLogin(stack.value, name) : [...stack.value, name]
    const replace = nested || (name === 'unlock' && !!readerUnlockComic(route.path, options?.chapter))
      || (!!options?.resumeChapter && readerUnlockComic(route.path, options.resumeChapter.position) === options.resumeChapter.comicId)
    if (!nested) origin.value = replace ? null : route.fullPath
    const previous = router.options.history.state.back
    const rechargeQuery = ['coins', 'premium', 'checkout'].includes(name)
      ? {
          rechargeTabs: options?.showRechargeTabs ? '1' : undefined,
          rechargeComic: options?.resumeChapter?.comicId,
          rechargeChapter: options?.resumeChapter?.chapterId,
          rechargePosition: options?.resumeChapter?.position,
        }
      : {}
    return navigateTo(
      { path: route.path, query: { ...route.query, ...(options?.replaceAuth ? { loginChapter: undefined, loginReturnTo: undefined } : {}), ...rechargeQuery, ...(name === 'unlock' ? { unlockChapter: options?.chapter } : {}), ...(name === 'login' ? { loginReturnTo: loginReturnTo(options?.returnTo), loginChapter: options?.chapter } : {}), ...(name === 'feedback' ? { feedbackOrderId: options?.orderId || undefined } : {}), sheet: nextStack.join('.') }, state: replace ? undefined : { sheetOriginBack: typeof previous === 'string' ? previous : null } },
      { replace },
    )
  }
  function leaveReaderPurchase(comicId: string) {
    const { back, sheetOriginBack } = router.options.history.state
    // Some purchase flows started in a sheet pushed on top of the reader.
    const steps = readerPurchaseBackSteps(route.path, back, sheetOriginBack)
    if (steps) router.go(-steps)
    else return navigateTo(`/comic/${comicId}`, { replace: true })
  }
  function closeSheet() {
    if (import.meta.client && origin.value && window.history.state?.back === origin.value) {
      router.back()
    }
    else {
      const { sheet: _, feedbackOrderId: _order, loginReturnTo: _returnTo, loginChapter: _loginChapter, unlockChapter: _chapter, rechargeTabs: _tabs, rechargeComic: _comic, rechargeChapter: _resume, rechargePosition: _position, ...query } = route.query
      return navigateTo({ path: route.path, query }, { replace: true })
    }
  }
  function backSheet() {
    if (stack.value.length < 2) return closeSheet()
    return navigateTo(
      { path: route.path, query: { ...route.query, ...(sheet.value === 'login' ? { loginChapter: undefined, loginReturnTo: undefined } : {}), ...(['coins', 'premium', 'checkout'].includes(sheet.value || '') ? { rechargeTabs: undefined, rechargeComic: undefined, rechargeChapter: undefined, rechargePosition: undefined } : {}), ...(sheet.value === 'unlock' ? { unlockChapter: undefined } : {}), ...(sheet.value === 'feedback' ? { feedbackOrderId: undefined } : {}), sheet: stack.value.slice(0, -1).join('.') } },
      { replace: true },
    )
  }
  return { sheet, stack, openSheet, closeSheet, backSheet, leaveReaderPurchase }
}
