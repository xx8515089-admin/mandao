const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function feedbackEmail(user: { email?: string | null, bindEmail?: string | null, accountId?: string | null } | null) {
  return [user?.email, user?.bindEmail, user?.accountId]
    .map(value => value?.trim() || '')
    .find(value => emailPattern.test(value)) || ''
}

export function feedbackPayload(email: string, content: string, orderId?: string) {
  const address = email.trim()
  const message = content.trim()
  if (!address) throw new Error('Email address is required.')
  if (address.length > 254 || !emailPattern.test(address)) throw new Error('Please enter a valid email address.')
  if (!message) throw new Error('Please enter your feedback.')
  if (message.length > 2000) throw new Error('Feedback must be 2000 characters or fewer.')
  const order = orderId?.trim()
  return { email: address, content: message, ...(order ? { orderId: order } : {}) }
}
