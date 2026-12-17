import type { Comic as ApiComic, ComicDetail, ChapterDetail, Chapter as ApiChapter, ComicPage } from '../types/backend.ts'
import type { Comic, Chapter, ChapterSummary } from '../types/comic.ts'
import { ApiError, type ApiEnvelope } from './api.ts'

export function mapComicPage(result: ApiEnvelope<ComicPage>) {
  return { list: (result.data?.list || []).map(mapComic), total: result.data?.totality ?? result.totality ?? 0 }
}

export function safeImage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
  }
  catch {
    return undefined
  }
}
export function mapChapterSummary(value: ApiChapter): ChapterSummary {
  return { id: String(value.id), number: value.number ?? 0, title: value.title || '', coverUrl: safeImage(value.image), date: value.date || '', readable: value.user_buy === 1, requiresLogin: value.is_login === 1, coins: value.coin ?? 0 }
}
export function mapComic(value: ApiComic): Comic {
  if (value.id == null) throw new ApiError('Comic ID is missing from the service response.')
  const chapters = value.chapters?.map(mapChapterSummary).sort((a, b) => a.number - b.number)
  return {
    id: String(value.id), title: value.title || '', englishTitle: value.title || '', author: value.author || '',
    description: value.description || '', genres: (value.genres || []).map(g => g.genre || '').filter(Boolean),
    genreIds: Object.fromEntries((value.genres || []).filter(g => g.id != null && g.genre).map(g => [g.genre!, String(g.id)])),
    cover: -1, coverUrl: safeImage(value.image), bannerUrl: safeImage(value.banner), color: '#ff7043',
    rating: (value.score ?? 0) * 2, readers: value.view_times ?? 0, chapters: chapters?.length ?? 0,
    chapterList: chapters, collected: value.is_collect === 1, status: value.state === 1 ? 'Completed' : 'Ongoing',
    updatedAt: value.updatedDate || '',
  }
}
export function mapDetail(value: ComicDetail): Comic {
  return mapComic(value)
}
export function mapChapter(value: ChapterDetail, position: number): Chapter {
  let pages: unknown
  try {
    pages = JSON.parse(value.pages || '[]')
  }
  catch { throw new ApiError('Invalid chapter image data.') }
  if (!Array.isArray(pages)) throw new ApiError('Invalid chapter image data.')
  const images = pages.map((page) => {
    const url = safeImage(page)
    if (!url) throw new ApiError('Invalid chapter image data.')
    return url
  })
  return { id: String(value.id), number: position, title: value.title || '', pages: images, demo: false }
}
