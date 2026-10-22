import type { Chapter, Comic } from '../types/comic.ts'
import { ApiError, apiCode } from './api.ts'

/** A saved ID locates a chapter; the chapter endpoint still checks access. */
export async function loadReadingChapter(
  position: number,
  savedId: string | undefined,
  getComic: () => Promise<Comic>,
  getChapter: (id: string, position: number) => Promise<Chapter>,
  detail?: Comic,
): Promise<Chapter> {
  const chapterId = (comic: Comic) => {
    const id = comic.chapterList?.[position - 1]?.id
    if (!id) throw new ApiError('Chapter unavailable', -404)
    return id
  }
  const hint = savedId?.trim()
  const id = detail ? chapterId(detail) : hint || chapterId(await getComic())
  try {
    return await getChapter(id, position)
  }
  catch (error) {
    // A removed/replaced chapter ID can be repaired from the current directory.
    // Login, payment and network failures must keep their original meaning.
    if (detail || !hint || apiCode(error) !== -404) throw error
    const currentId = chapterId(await getComic())
    if (currentId === id) throw error
    return getChapter(currentId, position)
  }
}
