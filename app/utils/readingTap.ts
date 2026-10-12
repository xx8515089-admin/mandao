export interface ReadingPointer {
  id: number
  x: number
  y: number
  time: number
  scroll: number
}

// A swipe, long press, or scrolling gesture must never toggle reader controls.
export function createReadingTap() {
  let origin: ReadingPointer | undefined
  function cancel() {
    origin = undefined
  }
  function move(point: ReadingPointer) {
    if (!origin || origin.id !== point.id) return
    if (Math.hypot(point.x - origin.x, point.y - origin.y) > 10
      || Math.abs(point.scroll - origin.scroll) > 6) cancel()
  }
  return {
    cancel,
    start(point: ReadingPointer) { origin = point },
    move,
    end(point: ReadingPointer) {
      move(point)
      const start = origin
      cancel()
      return !!start && start.id === point.id && point.time - start.time <= 350
    },
  }
}
