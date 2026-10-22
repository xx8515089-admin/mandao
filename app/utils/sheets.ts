export const sheetNames = [
  'login',
  'email',
  'register',
  'reset',
  'language',
  'appearance',
  'premium',
  'coins',
  'checkout',
  'feedback',
  'category',
  'profile',
  'chapters',
  'unlock',
  'reader-settings',
  'share',
  'rating',
  'comments',
] as const
export type SheetName = (typeof sheetNames)[number]

export function unlockChapterPosition(value: unknown): number | undefined {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined
  const position = Number(value)
  return Number.isSafeInteger(position) ? position : undefined
}

export function loginChapterTarget(path: string, value: unknown) {
  const position = unlockChapterPosition(value)
  const match = /^\/(?:comic\/([\w-]+)|read\/([\w-]+)\/[1-9]\d*)\/?$/.exec(path)
  const comicId = match?.[1] || match?.[2]
  return position && comicId ? { comicId, position } : undefined
}

export function sheetAfterLogin(stack: SheetName[], next: SheetName): SheetName[] {
  const index = stack.findIndex(name => ['login', 'email', 'register', 'reset'].includes(name))
  const previous = index < 0 ? stack : stack.slice(0, index)
  return previous.at(-1) === next ? previous : [...previous, next]
}
export const accountDestinations = ['/account/settings', '/account/coins', '/account/orders', '/account/characters', '/account/subscription'] as const
export type AccountDestination = (typeof accountDestinations)[number]

export function loginReturnTo(value: unknown): AccountDestination | undefined {
  return typeof value === 'string' && accountDestinations.includes(value as AccountDestination)
    ? value as AccountDestination
    : undefined
}

export function parseSheets(value: unknown): SheetName[] {
  if (typeof value !== 'string') return []
  const names = value.split('.')
  return names.length <= 8 && names.every(name => sheetNames.includes(name as SheetName))
    ? (names as SheetName[])
    : []
}
