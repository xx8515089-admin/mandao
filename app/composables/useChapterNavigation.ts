import type { Comic, ChapterSummary } from '~/types/comic'
import { chapterIsLocked } from '~/utils/chapterAccess'
import { chapterNavigationInterrupted, createChapterNavigation } from '~/utils/chapterNavigation'
import { apiCode, apiMessage } from '~/utils/api'
import { useComicRepository } from '~/services/comics'

export function useChapterNavigation(comic: () => Comic | null | undefined, ensureComic?: () => Promise<Comic>, afterLogin = false) {
  const { loggedIn, isMember, balance, revision } = useAccount()
  const { openSheet } = useSheet()
  const { automaticUnlock } = useAccountPreferences()
  const { confirmationRequired } = useSessionBinding()
  const route = useRoute()
  const { context } = useComicPreview()
  const { purchase, hasConfirmedPurchase } = useChapterPurchase()
  const { prepareChapter } = usePayment()
  const repo = useComicRepository()
  const openingChapter = ref(false)
  const chapterNavigationError = ref('')
  let active = true
  onBeforeUnmount(() => {
    active = false
  })
  const navigateChapter = createChapterNavigation({
    // Login invalidates chapter permissions. Always resolve the account-aware
    // directory before buying, even when a previous snapshot is still visible.
    comic,
    refreshAccess: afterLogin,
    ensureComic,
    access: () => ({ loggedIn: loggedIn.value, member: isMember.value, automatic: automaticUnlock.value }),
    confirmedPurchase: hasConfirmedPurchase,
    current: () => {
      const origin = route.fullPath
      const account = revision.value
      // useApi clears an expired session before surfacing -401. Still show
      // sign-in on this page, but never resume an old account's navigation.
      return error => active && route.fullPath === origin
        && (revision.value === account || (apiCode(error) === -401 && !loggedIn.value))
    },
    pending: (value) => {
      openingChapter.value = value
      if (value) chapterNavigationError.value = ''
    },
    buy: async (target) => {
      const result = await purchase(target)
      if (result.chapter) prepareChapter(target, result.chapter)
      return result
    },
    gate: async (panel, target) => {
      // The login sheet intercepts this attempt before the reader can load the chapter.
      if (panel === 'login') void repo.chapterById(target.chapterId, target.position).catch(() => {})
      return openSheet(panel, { chapter: target.position, replaceAuth: afterLogin })
    },
    read: async (target) => {
      const path = `/read/${target.comicId}/${target.position}`
      // A direct reader login can resume this same route. Refresh its previous
      // access error before closing auth, so the reader cannot buy it twice.
      if (afterLogin && route.path === path) await refreshNuxtData(`chapter-${context.value}-${target.comicId}-${target.position}`)
      return navigateTo(path, { replace: afterLogin })
    },
    failed: async (error, target) => {
      if (apiCode(error) === -102 && target) {
        void balance().catch(() => {})
        const result = await openSheet('premium', { showRechargeTabs: false, resumeChapter: target, replaceAuth: afterLogin })
        return !chapterNavigationInterrupted(result)
      }
      if (apiCode(error) === -401) {
        const result = await openSheet('login', { chapter: target?.position, replaceAuth: afterLogin })
        return !chapterNavigationInterrupted(result)
      }
      chapterNavigationError.value = apiMessage(error)
      return false
    },
  })
  function openChapter(position: number) {
    confirmationRequired.value = false
    return navigateChapter(position)
  }
  function onChapterClick(event: MouseEvent, position: number) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void openChapter(position)
  }
  const isLocked = (chapter: ChapterSummary) => !hasConfirmedPurchase(chapter.id) && chapterIsLocked(chapter, isMember.value)
  return { onChapterClick, openChapter, isLocked, openingChapter, chapterNavigationError }
}
