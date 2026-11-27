import type { Comic } from '../types/comic.ts'
import type { PaymentChapter } from './paymentContinuation.ts'
import { chapterGate, chapterIsLocked } from './chapterAccess.ts'

export type ChapterNavigationResult = 'opened' | 'sheet' | 'cancelled' | 'failed'

interface ChapterNavigation {
  comic: () => Comic | null | undefined
  ensureComic?: () => Promise<Comic>
  refreshAccess?: boolean
  access: () => { loggedIn: boolean, member: boolean, automatic: boolean }
  confirmedPurchase?: (chapterId: string) => boolean
  current: () => (error?: unknown) => boolean
  pending: (value: boolean) => void
  buy: (target: PaymentChapter) => Promise<{ individuallyPurchased: boolean }>
  gate: (panel: 'login' | 'unlock', target: PaymentChapter) => Promise<unknown>
  read: (target: PaymentChapter) => Promise<unknown>
  failed: (error: unknown, target?: PaymentChapter) => Promise<boolean>
}

export function chapterNavigationInterrupted(result: unknown) {
  return result === false || result instanceof Error
}

// Both the Next link and the pull gesture must finish access checks on the
// current page. In particular, auto unlock must not navigate before buying.
export function createChapterNavigation(actions: ChapterNavigation) {
  let opening = false
  return async function open(position: number): Promise<ChapterNavigationResult> {
    if (opening) return 'cancelled'
    opening = true
    const current = actions.current()
    let target: PaymentChapter | undefined
    actions.pending(true)
    try {
      const cached = actions.comic()
      const comic = !actions.refreshAccess && cached?.chapterList ? cached : await actions.ensureComic?.()
      if (!current()) return 'cancelled'
      const chapter = Number.isSafeInteger(position) && position > 0 ? comic?.chapterList?.[position - 1] : undefined
      if (!comic || !chapter) throw new Error('Chapter unavailable')
      target = { comicId: comic.id, chapterId: chapter.id, position }
      const access = actions.access()
      const confirmed = access.loggedIn && actions.confirmedPurchase?.(chapter.id)
      const panel = confirmed ? undefined : chapterGate(chapter, access.loggedIn, access.member, access.automatic)
      if (panel) {
        const result = await actions.gate(panel, target)
        return chapterNavigationInterrupted(result) ? 'failed' : 'sheet'
      }
      if (!confirmed && chapterIsLocked(chapter, access.member) && chapter.coins > 0 && access.automatic) {
        const purchase = await actions.buy(target)
        if (!current()) return 'cancelled'
        if (purchase.individuallyPurchased) chapter.readable = true
      }
      if (!current()) return 'cancelled'
      const result = await actions.read(target)
      return chapterNavigationInterrupted(result) ? 'failed' : 'opened'
    }
    catch (error) {
      if (!current(error)) return 'cancelled'
      return await actions.failed(error, target) ? 'sheet' : 'failed'
    }
    finally {
      opening = false
      actions.pending(false)
    }
  }
}
