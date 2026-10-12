import type { Comic } from '../types/comic.ts'

export interface ComicPreview {
  context: string
  comic: Comic
}

export function createComicPreview(comic: Comic, context: string): ComicPreview {
  // Reuse display fields, but always obtain chapters and account state from details.
  return { context, comic: { ...comic, chapters: 0, chapterList: undefined, collected: undefined } }
}

export function selectComicPreview(preview: ComicPreview | null, id: string, context: string): Comic | undefined {
  return preview?.context === context && preview.comic.id === id ? preview.comic : undefined
}
