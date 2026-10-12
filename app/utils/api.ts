export interface ApiEnvelope<T> {
  code: number
  message?: string
  msg?: string
  data: T
  totality?: number
}

export function apiId(value: string | number): number {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError('Invalid content ID.')
  return id
}

export class ApiError extends Error {
  code: number
  constructor(message: string, code = -1) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

export function checkEnvelope<T>(value: ApiEnvelope<T>): ApiEnvelope<T> {
  if (!value || typeof value !== 'object' || typeof value.code !== 'number')
    throw new ApiError('Invalid service response.')
  if (value.code !== 0) throw new ApiError(value.code === 500 ? 'Service temporarily unavailable. Please try again later.' : value.message || value.msg || 'Request failed.', value.code)
  return value
}

export function apiMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Service unavailable. Please try again.'
}

export function apiCode(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'code' in error) return Number(error.code)
}
