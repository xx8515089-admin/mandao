import type { ChapterSummary } from '../types/comic.ts'

export function chapterIsLocked(chapter: ChapterSummary, member: boolean) {
  return !member && !chapter.readable
}

export function chapterGate(chapter: ChapterSummary, loggedIn: boolean, member: boolean, automaticUnlock: boolean) {
  if (!loggedIn && (chapter.requiresLogin || (!chapter.readable && chapter.coins > 0))) return 'login'
  if (chapterIsLocked(chapter, member) && chapter.coins > 0 && !automaticUnlock) return 'unlock'
}
