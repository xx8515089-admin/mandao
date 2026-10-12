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
  'reader-settings',
  'share',
  'rating',
] as const
export type SheetName = (typeof sheetNames)[number]
export function parseSheets(value: unknown): SheetName[] {
  if (typeof value !== 'string') return []
  const names = value.split('.')
  return names.length <= 8 && names.every(name => sheetNames.includes(name as SheetName))
    ? (names as SheetName[])
    : []
}
