export interface ChapterPullPoint {
  x: number
  y: number
}

// Arm only on a fresh gesture at the bottom. Reaching 100% is reversible until release.
export function createChapterPull(threshold = 120) {
  let origin: ChapterPullPoint | undefined
  let progress = 0
  function cancel() {
    origin = undefined
    progress = 0
  }
  function move(point: ChapterPullPoint, allowed: boolean) {
    if (!origin) return 0
    const up = origin.y - point.y
    if (!allowed || Math.abs(point.x - origin.x) > Math.max(12, Math.abs(up))) {
      cancel()
      return 0
    }
    progress = Math.max(0, Math.min(1, (up - 8) / (threshold - 8)))
    return progress
  }
  return {
    get active() { return !!origin },
    cancel,
    start(point: ChapterPullPoint, allowed: boolean) {
      cancel()
      if (allowed) origin = point
      return !!origin
    },
    move,
    release(point: ChapterPullPoint, allowed: boolean) {
      const ready = move(point, allowed) === 1
      cancel()
      return ready
    },
  }
}
