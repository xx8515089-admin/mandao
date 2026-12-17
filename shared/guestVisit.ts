export function isVisitDetail(path: string) {
  return path === '/api/comics/details' || path === '/api/comics/chapter/details'
}

export function validGuestUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,100}$/.test(value)
}
