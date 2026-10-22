export type Genre = string
export interface ChapterSummary {
  requiresLogin?: boolean
  id: string
  number: number
  title: string
  coverUrl?: string
  date?: string
  readable: boolean
  coins: number
}
export interface Comic {
  id: string
  title: string
  englishTitle: string
  author: string
  genres: Genre[]
  genreIds?: Record<string, string>
  description: string
  cover: number
  coverUrl?: string
  bannerUrl?: string
  chapterList?: ChapterSummary[]
  collected?: boolean
  color: string
  rating: number
  readers: number
  chapters: number
  status: 'Ongoing' | 'Completed'
  updatedAt: string
  badge?: string
}
export interface ComicQuery {
  search?: string
  genre?: string
  status?: string
  sort?: string
}
export interface Chapter {
  id?: string
  number: number
  title: string
  pages: string[]
  demo: boolean
}
export interface ReadingProgress {
  chapter: number
  updatedAt: string
  position?: ReadingPosition
  comic?: Pick<Comic, 'title' | 'cover' | 'coverUrl' | 'genres' | 'status'> & Partial<Pick<Comic, 'chapters'>>
}
export interface ReadingPosition {
  chapterId?: string
  scrollY: number
  pageIndex?: number
  pageOffset?: number
  percent?: number
}
