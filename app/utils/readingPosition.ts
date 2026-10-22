import type { ReadingPosition } from '../types/comic.ts'

export function parseReadingPosition(value: unknown): ReadingPosition | undefined {
  if (!value || typeof value !== 'object') return
  const item = value as Record<string, unknown>
  if (typeof item.scrollY !== 'number' || !Number.isFinite(item.scrollY) || item.scrollY < 0) return
  const position: ReadingPosition = { scrollY: item.scrollY }
  if (typeof item.percent === 'number' && Number.isFinite(item.percent) && item.percent >= 0 && item.percent <= 1) position.percent = item.percent
  if (typeof item.chapterId === 'string' && item.chapterId.length <= 100) position.chapterId = item.chapterId
  if (typeof item.pageIndex === 'number' && Number.isSafeInteger(item.pageIndex) && item.pageIndex >= 0
    && typeof item.pageOffset === 'number' && Number.isFinite(item.pageOffset) && item.pageOffset >= 0 && item.pageOffset <= 1) {
    position.pageIndex = item.pageIndex
    position.pageOffset = item.pageOffset
  }
  return position
}

export function readingAnchor(pages: { top: number, height: number }[], scrollY: number): Pick<ReadingPosition, 'pageIndex' | 'pageOffset'> {
  if (!pages.length || scrollY <= 0) return {}
  let pageIndex = 0
  for (let index = 0; index < pages.length; index++) {
    if (pages[index]!.top > scrollY) break
    pageIndex = index
  }
  const page = pages[pageIndex]!
  return { pageIndex, pageOffset: Math.min(1, Math.max(0, (scrollY - page.top) / Math.max(1, page.height))) }
}

// Panels are ordered vertically. Measure only O(log n) panels per frame,
// rather than forcing layout for every image on every scroll event.
export function measuredReadingAnchor(count: number, measure: (index: number) => { top: number, height: number }, scrollY: number): Pick<ReadingPosition, 'pageIndex' | 'pageOffset'> {
  if (!count || scrollY <= 0) return {}
  let low = 0
  let high = count - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (measure(middle).top <= scrollY) low = middle
    else high = middle - 1
  }
  const page = measure(low)
  return { pageIndex: low, pageOffset: Math.min(1, Math.max(0, (scrollY - page.top) / Math.max(1, page.height))) }
}
