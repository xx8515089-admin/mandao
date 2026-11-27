import type { Chapter, Comic, ReadingPosition } from '~/types/comic'
import { measuredReadingAnchor } from '~/utils/readingPosition'

export function useReaderPosition(contentId: string, comicId: string, chapterNumber: number, chapter: () => Chapter | null | undefined, comic: () => Comic | null | undefined) {
  const { history, historyKey, markRead } = useLibrary()
  const readingKey = historyKey.value
  const { query } = useRoute()
  const restoreThrough = ref(-1)
  let content: HTMLElement | null = null
  let observer: ResizeObserver | undefined
  let target: ReadingPosition | undefined
  let lastPosition: ReadingPosition | undefined
  let restored = false
  let readable = false
  let mounted = false
  let leaving = false
  let frame = 0
  let captureFrame = 0
  let panelElements: HTMLElement[] = []
  let restoreTimer: ReturnType<typeof setTimeout> | undefined
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  const removeHooks: (() => void)[] = []

  function save() {
    clearTimeout(saveTimer)
    if (!readable || !lastPosition || leaving) return
    markRead(comicId, chapterNumber, lastPosition, readingKey === historyKey.value ? comic() || undefined : undefined, readingKey)
  }
  function pages() {
    return panelElements
  }
  function capture() {
    if (!mounted || leaving || readingKey !== historyKey.value || !readable || (target && !restored)) return
    const scrollY = Math.max(0, window.scrollY)
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    lastPosition = {
      chapterId: chapter()?.id,
      scrollY,
      percent: maxScroll ? Math.min(1, scrollY / maxScroll) : 0,
      ...measuredReadingAnchor(pages().length, (index) => {
        const rect = pages()[index]!.getBoundingClientRect()
        return { top: rect.top + scrollY, height: rect.height }
      }, scrollY),
    }
  }
  function restore() {
    if (!target || leaving || !content || !chapter() || (!chapter()?.demo && !chapter()?.pages.length)) return
    const elements = pages()
    let top = target.scrollY
    if (target.pageIndex !== undefined && elements.length) {
      const index = Math.min(target.pageIndex, elements.length - 1)
      // Images before the saved panel must have real heights before positioning.
      // Once the browser knows the intrinsic dimensions, layout is accurate even
      // while the rest of an image is still downloading.
      for (let i = 0; i <= index; i++) {
        const element = elements[i]
        if (!(element instanceof HTMLImageElement) || !element.naturalWidth) return
      }
      const rect = elements[index]!.getBoundingClientRect()
      top = rect.top + window.scrollY + rect.height * (target.pageOffset || 0)
    }
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: 'instant' })
    restored = true
    readable = true
    capture()
    clearTimeout(restoreTimer)
    if (Math.abs(window.scrollY - top) <= 1) restoreTimer = setTimeout(finishRestoring, 300)
  }
  function queueRestore() {
    if (frame || leaving) return
    frame = requestAnimationFrame(() => {
      frame = 0
      restore()
      capture()
    })
  }
  function finishRestoring() {
    clearTimeout(restoreTimer)
    target = undefined
    restoreThrough.value = -1
  }
  function stopRestoring(event: Event) {
    if (event instanceof KeyboardEvent && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Enter'].includes(event.key)) return
    finishRestoring()
  }
  function onScroll() {
    if (leaving) return
    // Nuxt/browser scroll restoration may run after the page transition hooks.
    // Keep it anchored briefly while layout settles, or until a new gesture.
    if (target) {
      queueRestore()
      return
    }
    if (!captureFrame) captureFrame = requestAnimationFrame(() => {
      captureFrame = 0
      capture()
    })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 500)
  }
  function onPageHide() {
    capture()
    save()
  }
  function onVisibility() {
    if (document.visibilityState === 'hidden') onPageHide()
  }
  function imageLoaded() {
    if (leaving || readingKey !== historyKey.value) return
    if (!readable) {
      readable = true
      const saved = history.value[comicId]
      const position = saved?.chapter === chapterNumber && (!saved.position?.chapterId || saved.position.chapterId === chapter()?.id)
        ? saved.position
        : undefined
      markRead(comicId, chapterNumber, { ...(position || { scrollY: 0 }), chapterId: chapter()?.id }, comic() || undefined, readingKey)
    }
    if (mounted) {
      panelElements = [...(content?.querySelectorAll<HTMLElement>('[data-reader-page]') || [])]
      queueRestore()
    }
  }
  onMounted(() => {
    mounted = true
    content = document.getElementById(contentId)
    panelElements = [...(content?.querySelectorAll<HTMLElement>('[data-reader-page]') || [])]
    const saved = history.value[comicId]
    const offset = typeof query.scrollTop === 'string' && query.scrollTop.trim() ? Number(query.scrollTop) : NaN
    if (Number.isFinite(offset) && offset >= 0) target = { scrollY: offset }
    else if (query.readType !== '0' && saved?.chapter === chapterNumber && saved.position
      && (!saved.position.chapterId || !chapter()?.id || saved.position.chapterId === chapter()?.id)) {
      target = { ...saved.position }
      restoreThrough.value = Math.min(target.pageIndex ?? -1, (chapter()?.pages.length || 1) - 1)
    }
    if (chapter()?.demo) imageLoaded()
    window.addEventListener('pointerdown', stopRestoring, { passive: true })
    window.addEventListener('wheel', stopRestoring, { passive: true })
    window.addEventListener('keydown', stopRestoring)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibility)
    observer = new ResizeObserver(queueRestore)
    if (content) observer.observe(content)
    void nextTick(queueRestore)
  })
  watch(chapter, async () => {
    if (!mounted || leaving) return
    if (target?.chapterId && chapter()?.id && target.chapterId !== chapter()?.id) finishRestoring()
    await nextTick()
    if (leaving) return
    panelElements = [...(content?.querySelectorAll<HTMLElement>('[data-reader-page]') || [])]
    if (target) restoreThrough.value = Math.min(target.pageIndex ?? -1, panelElements.length - 1)
    if (chapter()?.demo) imageLoaded()
    queueRestore()
  }, { flush: 'post' })
  const nuxt = useNuxtApp()
  function onPageReady() {
    if (mounted) queueRestore()
  }
  removeHooks.push(nuxt.hook('page:finish', onPageReady))
  removeHooks.push(nuxt.hook('page:transition:finish', onPageReady))
  onBeforeRouteLeave(() => {
    // Capture before router scroll resets or the outgoing DOM is destroyed.
    capture()
    save()
    leaving = true
  })
  onBeforeUnmount(() => {
    save()
    leaving = true
    clearTimeout(saveTimer)
    clearTimeout(restoreTimer)
    cancelAnimationFrame(frame)
    cancelAnimationFrame(captureFrame)
    observer?.disconnect()
    removeHooks.forEach(remove => remove())
    window.removeEventListener('pointerdown', stopRestoring)
    window.removeEventListener('wheel', stopRestoring)
    window.removeEventListener('keydown', stopRestoring)
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('pagehide', onPageHide)
    document.removeEventListener('visibilitychange', onVisibility)
  })
  return { restoreThrough, imageLoaded }
}
