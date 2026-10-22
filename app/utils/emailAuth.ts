export interface UserExistVO {
  status?: number | null
  emailRegisterStatus?: number | null
  tripartiteEmailBindStatus?: number | null
}

export type EmailAuthStage = 'email' | 'register' | 'login' | 'reset'

export function emailAuthStage(value: UserExistVO | null | undefined): Exclude<EmailAuthStage, 'email'> {
  if (value?.status === 0) return 'register'
  if (value?.status !== 1 || ![0, 1].includes(value.emailRegisterStatus!) || ![0, 1].includes(value.tripartiteEmailBindStatus!)) {
    throw new Error('Unable to check this email. Please try again.')
  }
  return value.emailRegisterStatus === 0 && value.tripartiteEmailBindStatus === 0 ? 'reset' : 'login'
}

export function validAuthEmail(value: string) {
  return value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function validateAuthPassword(password: string) {
  if (!password.trim()) throw new Error('Password is required.')
  if (new TextEncoder().encode(password).length > 72) throw new Error('Password must be at most 72 UTF-8 bytes.')
}
