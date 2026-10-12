// Require a fresh gesture at the boundary, rather than navigating when content
// loads into view or an earlier scroll reaches the end.
export function createEndScrollGesture() {
  let start: { x: number, y: number } | undefined
  let lastWheel: number | undefined
  let wheelArmed = false
  let wheelDistance = 0
  let triggered = false

  function reset() {
    start = undefined
    lastWheel = undefined
    wheelArmed = false
    wheelDistance = 0
    triggered = false
  }

  return {
    reset,
    touchStart(x: number, y: number, atEnd: boolean) {
      start = atEnd && !triggered ? { x, y } : undefined
    },
    touchEnd(x: number, y: number, atEnd: boolean) {
      const origin = start
      start = undefined
      if (!origin || triggered || !atEnd) return false
      const up = origin.y - y
      if (up < 60 || up < Math.abs(x - origin.x) * 1.5) return false
      triggered = true
      return true
    },
    cancelTouch() { start = undefined },
    wheel(x: number, y: number, atEnd: boolean, now: number) {
      if (triggered) return false
      if (lastWheel === undefined || now - lastWheel > 200) {
        wheelArmed = atEnd
        wheelDistance = 0
      }
      lastWheel = now
      if (!atEnd || y <= 0 || y <= Math.abs(x)) {
        wheelArmed = false
        wheelDistance = 0
      }
      if (!wheelArmed) return false
      wheelDistance += y
      if (wheelDistance < 80) return false
      triggered = true
      return true
    },
  }
}
