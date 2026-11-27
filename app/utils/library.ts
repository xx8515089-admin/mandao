import type { Comic, ReadingProgress } from '../types/comic.ts'
import { parseReadingPosition } from './readingPosition.ts'

export const LIBRARY_KEY = 'mando-library-v1'
export function historyStorageKey(nsfw: boolean) {
  return nsfw ? 'mando-history-v3:B' : 'mando-history-v3:A'
}

export function readModeHistory(storage: Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>, nsfw: boolean) {
  const key = historyStorageKey(nsfw)
  const current = storage.getItem(key)
  if (current !== null) return parseLibrary(current).history

  const history = parseLibrary(nsfw ? null : storage.getItem(LIBRARY_KEY)).history
  const prefix = 'mando-history-v2:'
  for (let i = 0; i < storage.length; i++) {
    const oldKey = storage.key(i)
    if (!oldKey?.startsWith(prefix)) continue
    let scope: unknown
    try {
      scope = JSON.parse(oldKey.slice(prefix.length))
    }
    catch {
      continue
    }
    if (!Array.isArray(scope) || scope.length !== 2 || scope[1] !== nsfw) continue
    for (const [id, entry] of Object.entries(parseLibrary(storage.getItem(oldKey)).history)) {
      if (!Object.hasOwn(history, id) || entry.updatedAt > history[id]!.updatedAt) history[id] = entry
    }
  }
  // An empty saved history also marks migration complete so deleted entries stay deleted.
  storage.setItem(key, JSON.stringify({ history }))
  return history
}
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
      const position = parseReadingPosition(item.position)
      const comic = isRecord(item.comic) && typeof item.comic.title === 'string' && item.comic.title.trim()
        ? {
            title: item.comic.title.slice(0, 500),
            cover: typeof item.comic.cover === 'number' && Number.isSafeInteger(item.comic.cover) ? item.comic.cover : -1,
            coverUrl: typeof item.comic.coverUrl === 'string' && /^https?:\/\//i.test(item.comic.coverUrl) ? item.comic.coverUrl : undefined,
            genres: Array.isArray(item.comic.genres) ? item.comic.genres.filter((genre): genre is string => typeof genre === 'string').slice(0, 20) : [],
            status: item.comic.status === 'Completed' ? 'Completed' as const : 'Ongoing' as const,
            ...(typeof item.comic.chapters === 'number' && Number.isSafeInteger(item.comic.chapters) && item.comic.chapters >= 0 ? { chapters: item.comic.chapters } : {}),
          }
        : undefined
      entries.push([
        id,
        { chapter: item.chapter, updatedAt: new Date(item.updatedAt).toISOString(), ...(position ? { position } : {}), ...(comic ? { comic } : {}) },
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

export function readingComicSnapshot(comic: Comic): NonNullable<ReadingProgress['comic']> {
  return { title: comic.title, cover: comic.cover, coverUrl: comic.coverUrl, genres: [...comic.genres], status: comic.status, chapters: comic.chapters }
}

/** Display local records without treating cached metadata as reading/payment authority. */
export function readingHistoryComic(id: string, progress: ReadingProgress): Comic {
  const saved = progress.comic
  return {
    id, title: saved?.title || `#${id}`, englishTitle: '', author: '', description: '',
    cover: saved?.cover ?? -1, coverUrl: saved?.coverUrl, genres: saved?.genres || [],
    status: saved?.status || 'Ongoing', chapters: saved?.chapters ?? 0,
    color: '#ff7043', rating: 0, readers: 0, updatedAt: progress.updatedAt,
  }
}

export function historyResumeChapter(comic: Comic, progress?: ReadingProgress): number {
  // Older snapshots do not contain a chapter count. Keep their saved position;
  // the reader resolves missing chapter IDs and checks access on entry.
  return resumeChapter(comic, progress) ?? progress?.chapter ?? 1
}

export function completeHistoryComic(history: LibraryData['history'], id: string, updatedAt: string, comic: Comic): LibraryData['history'] {
  const progress = history[id]
  // A late metadata response must not restore deleted records or replace a
  // newer reading snapshot, timestamp, or exact scroll position.
  if (!progress || progress.comic || progress.updatedAt !== updatedAt || comic.id !== id || !comic.title.trim()) return history
  return { ...history, [id]: { ...progress, comic: readingComicSnapshot(comic) } }
}
