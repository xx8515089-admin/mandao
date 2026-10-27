import { Buffer } from 'node:buffer'
import { createDecipheriv } from 'node:crypto'

export class BackendResponseConfigurationError extends Error {
  constructor() {
    super('Backend response decryption is not configured')
    this.name = 'BackendResponseConfigurationError'
  }
}

export function decodeBackendResponse(payload: unknown, key: string, iv: string): Record<string, unknown> {
  let result: unknown = payload
  if (typeof payload === 'string') {
    const encoded = payload.trim()
    // Buffer's Base64 decoder tolerates malformed input; reject it explicitly.
    if (!encoded || !/^(?:[A-Z\d+/]{4})*(?:[A-Z\d+/]{2}==|[A-Z\d+/]{3}=)?$/i.test(encoded))
      throw new Error('Invalid backend response')
    const keyBytes = Buffer.from(key, 'utf8')
    const ivBytes = Buffer.from(iv, 'utf8')
    if (keyBytes.length !== 16 || ivBytes.length !== 16)
      throw new BackendResponseConfigurationError()
    try {
      // Matches Java AES/CTR/NoPadding with UTF-8 key/IV and Base64 output.
      const decipher = createDecipheriv('aes-128-ctr', keyBytes, ivBytes)
      const plaintext = Buffer.concat([decipher.update(Buffer.from(encoded, 'base64')), decipher.final()])
      result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))
    }
    catch {
      // Never include key material, ciphertext or decrypted content in errors.
      throw new Error('Invalid backend response')
    }
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)
    || !('code' in result) || typeof result.code !== 'number' || !Number.isFinite(result.code))
    throw new Error('Invalid backend response')
  return result as Record<string, unknown>
}
