export function contentError(error: unknown, label: string) {
  const status
    = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : 503
  const missing = status === 404
  const message = missing
    ? `Could not find ${label}. It may have been removed.`
    : `${label} is unavailable. Please try again.`
  return {
    fatal: true,
    statusCode: missing ? 404 : 503,
    statusMessage: missing ? 'Not Found' : 'Service Unavailable',
    message,
    data: { userMessage: message },
  }
}
