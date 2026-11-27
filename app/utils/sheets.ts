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

export function readerUnlockComic(path: string, position: unknown): string | undefined {
  const match = /^\/read\/([\w-]+)\/([1-9]\d*)\/?$/.exec(path)
  const chapter = unlockChapterPosition(match?.[2])
  if (chapter !== undefined && chapter === position) return match?.[1]
}

export function readerPurchaseBackSteps(path: string, back: unknown, sheetOriginBack: unknown): number {
  const isPage = (value: unknown): value is string => typeof value === 'string' && /^\/(?![/\\])/.test(value)
  const isSamePage = (value: string) => value.split(/[?#]/, 1)[0]?.replace(/\/$/, '') === path.replace(/\/$/, '')
  if (!isPage(back)) return 0
  if (!isSamePage(back)) return 1
  return isPage(sheetOriginBack) && !isSamePage(sheetOriginBack) ? 2 : 0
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
