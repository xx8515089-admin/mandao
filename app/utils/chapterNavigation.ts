import type { Comic } from '../types/comic.ts'
import type { PaymentChapter } from './paymentContinuation.ts'
import { chapterGate, chapterIsLocked } from './chapterAccess.ts'

interface ChapterNavigation {
  comic: () => Comic | null | undefined
  ensureComic?: () => Promise<Comic>
  refreshAccess?: boolean
  access: () => { loggedIn: boolean, member: boolean, automatic: boolean }
  current: () => (error?: unknown) => boolean
  pending: (value: boolean) => void
  buy: (target: PaymentChapter) => Promise<{ individuallyPurchased: boolean }>
  gate: (panel: 'login' | 'unlock', target: PaymentChapter) => Promise<unknown>
  read: (target: PaymentChapter) => Promise<unknown>
  failed: (error: unknown, target?: PaymentChapter) => Promise<unknown>
}

// Both the Next link and the pull gesture must finish access checks on the
// current page. In particular, auto unlock must not navigate before buying.
export function createChapterNavigation(actions: ChapterNavigation) {
  let opening = false
  return async function open(position: number) {
    if (opening) return false
    opening = true
    const current = actions.current()
    let target: PaymentChapter | undefined
    actions.pending(true)
    try {
      const cached = actions.comic()
      const comic = !actions.refreshAccess && cached?.chapterList ? cached : await actions.ensureComic?.()
      if (!current()) return false
      const chapter = Number.isSafeInteger(position) && position > 0 ? comic?.chapterList?.[position - 1] : undefined
      if (!comic || !chapter) throw new Error('Chapter unavailable')
      target = { comicId: comic.id, chapterId: chapter.id, position }
      const access = actions.access()
      const panel = chapterGate(chapter, access.loggedIn, access.member, access.automatic)
      if (panel) {
        await actions.gate(panel, target)
        return false
      }
      if (chapterIsLocked(chapter, access.member) && chapter.coins > 0 && access.automatic) {
        const purchase = await actions.buy(target)
        if (!current()) return false
        if (purchase.individuallyPurchased) chapter.readable = true
      }
      if (!current()) return false
      const result = await actions.read(target)
      return result !== false && !(result instanceof Error)
    }
    catch (error) {
      if (current(error)) await actions.failed(error, target)
      return false
    }
    finally {
      opening = false
      actions.pending(false)
    }
  }
}
