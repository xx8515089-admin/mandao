import type { Comic, ReadingProgress } from '../types/comic.ts'

export const LIBRARY_KEY = 'mando-library-v1'
export interface LibraryData {
  favorites: string[]
  history: Record<string, ReadingProgress>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isId = (value: unknown): value is string =>
  typeof value === 'string'
  && value.trim().length > 0
  && !['__proto__', 'constructor', 'prototype'].includes(value)

/** Recover valid entries independently; one damaged record must not discard the whole library. */
export function parseLibrary(raw: string | null): LibraryData {
  const empty = { favorites: [], history: {} }
  let saved: unknown
  try {
    saved = JSON.parse(raw || '{}')
  }
  catch {
    return empty
  }
  if (!isRecord(saved)) return empty
  const favorites = Array.isArray(saved.favorites) ? [...new Set(saved.favorites.filter(isId))] : []
  const entries: [string, ReadingProgress][] = []
  if (isRecord(saved.history)) {
    for (const [id, item] of Object.entries(saved.history)) {
      if (
        !isId(id)
        || !isRecord(item)
        || typeof item.chapter !== 'number'
        || !Number.isSafeInteger(item.chapter)
        || item.chapter < 1
        || typeof item.updatedAt !== 'string'
        || !Number.isFinite(Date.parse(item.updatedAt))
      )
        continue
      entries.push([
        id,
        { chapter: item.chapter, updatedAt: new Date(item.updatedAt).toISOString() },
      ])
    }
  }
  return { favorites, history: Object.fromEntries(entries) }
}

export function resumeChapter(comic: Comic, progress?: ReadingProgress): number | null {
  if (!Number.isSafeInteger(comic.chapters) || comic.chapters < 1) return null
  const chapter
    = progress && Number.isSafeInteger(progress.chapter) && progress.chapter > 0
      ? progress.chapter
      : 1
  return Math.min(chapter, comic.chapters)
}

export function recentComics(comics: Comic[], history: LibraryData['history']): Comic[] {
  return comics
    .filter(comic => Object.hasOwn(history, comic.id) && resumeChapter(comic, history[comic.id]))
    .sort((a, b) => history[b.id]!.updatedAt.localeCompare(history[a.id]!.updatedAt))
}
