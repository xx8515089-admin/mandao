// Each browser app owns its cache. Never share account-dependent data across SSR requests.
export function createRequestCache(limit = 40, now = Date.now) {
  const values = new Map<string, { expires: number, value: unknown }>()
  const pending = new Map<string, Promise<unknown>>()

  function read<T>(key: string, load: () => Promise<T>, ttl: number): Promise<T> {
    const cached = values.get(key)
    if (cached && cached.expires > now()) return Promise.resolve(cached.value as T)
    values.delete(key)
    const running = pending.get(key)
    if (running) return running as Promise<T>

    const request = Promise.resolve().then(load).then((value) => {
      values.set(key, { value, expires: now() + ttl })
      while (values.size > limit) values.delete(values.keys().next().value!)
      return value
    }).finally(() => {
      pending.delete(key)
    })
    pending.set(key, request)
    return request
  }

  return { read }
}
