import { createHash } from 'node:crypto'

// This fingerprint identifies the cookie a page was initialized with. It is
// never accepted as an authentication credential or forwarded to the backend.
export function sessionIdentity(token: string | undefined) {
  return token ? createHash('sha256').update(token).digest('hex') : null
}
