import type { Comic, ComicQuery } from '../types/comic.ts'

export function filterComics(items: Comic[], query: ComicQuery = {}): Comic[] {
  const search = query.search?.trim().toLocaleLowerCase() ?? ''
  const result = items.filter(
    comic =>
      (!search
        || `${comic.title} ${comic.author} ${comic.englishTitle} ${comic.genres.join(' ')}`
          .toLocaleLowerCase()
          .includes(search))
        && (!query.genre
          || query.genre === 'All'
          || comic.genres.some(genre => genre === query.genre))
        && (!query.status || query.status === 'All' || comic.status === query.status),
  )
  if (query.sort === 'rating') return result.sort((a, b) => b.rating - a.rating)
  if (query.sort === 'updated') return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return result.sort((a, b) => b.readers - a.readers)
}
export const formatReaders = (readers: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(readers)
export function validChapter(value: unknown, total: number): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)))
    return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= 1 && number <= total ? number : null
}

export function queryText(value: unknown): string {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' ? first.trim() : ''
}

export function normalizeQuery(query: Record<string, unknown>, allowedGenres = ['Fantasy', 'Romance', 'Slice of life', 'Mystery', 'Sci-fi', 'Adventure']): Required<ComicQuery> {
  const genreAliases: Record<string, string> = {
    全部: 'All',
    奇幻: 'Fantasy',
    恋爱: 'Romance',
    日常: 'Slice of life',
    悬疑: 'Mystery',
    科幻: 'Sci-fi',
    冒险: 'Adventure',
  }
  const rawGenre = queryText(query.genre)
  const genre = genreAliases[rawGenre] || rawGenre
  const status = queryText(query.status)
  const sort = queryText(query.sort)
  return {
    search: queryText(query.q),
    genre: allowedGenres.includes(genre) || /^[1-9]\d*$/.test(genre)
      ? genre
      : 'All',
    status: ['Ongoing', 'Completed'].includes(status) ? status : 'All',
    sort: ['rating', 'updated'].includes(sort) ? sort : 'popular',
  }
}
