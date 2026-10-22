import type { OAuth2Client } from 'google-auth-library'

export const googleNonceCookie = 'mando-google-nonce'
let client: Promise<OAuth2Client> | undefined
function googleClient() {
  // Ordinary page requests and nonce creation do not need the Google SDK.
  return client ??= import('google-auth-library').then(({ OAuth2Client }) =>
    new OAuth2Client({ transporterOptions: { fetchImplementation: globalThis.fetch, timeout: 10000 } }),
  ).catch((error: unknown) => {
    client = undefined
    throw error
  })
}

export async function verifyGoogleCredential(
  accessToken: unknown,
  clientId: string,
  nonce: string | undefined,
  suppliedNonce: unknown,
) {
  if (!clientId || !nonce || suppliedNonce !== nonce || typeof accessToken !== 'string' || !accessToken || accessToken.length > 16384) {
    throw new Error('Google sign-in failed. Please try again.')
  }
  const token = await (await googleClient()).getTokenInfo(accessToken)
  if (token.aud !== clientId || !(token.expiry_date > Date.now())) {
    throw new Error('Google sign-in failed. Please try again.')
  }
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  })
  if (!response.ok) throw new Error('Google sign-in failed. Please try again.')
  const profile = await response.json() as { sub?: string, email?: string, email_verified?: boolean, name?: string, picture?: string }
  if (!profile.sub || profile.sub !== (token.sub || token.user_id) || !profile.email || profile.email_verified !== true) {
    throw new Error('Google sign-in failed. Please try again.')
  }
  return {
    type: 'google',
    accountId: profile.sub,
    email: profile.email,
    nickname: profile.name || 'Google User',
    ...(profile.picture?.startsWith('https://') ? { profile: profile.picture } : {}),
  }
}
