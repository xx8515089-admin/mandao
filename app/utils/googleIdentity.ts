export interface GoogleTokenClient {
  requestAccessToken: (options: { prompt: 'select_account' }) => void
}

export interface GoogleIdentity {
  initTokenClient: (options: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (response: { access_token?: string, error?: string }) => void
    error_callback: (error: { type: string }) => void
  }) => GoogleTokenClient
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleIdentity } }
  }
}

let loading: Promise<GoogleIdentity> | undefined

export function loadGoogleIdentity(): Promise<GoogleIdentity> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2)
  if (loading) return loading
  loading = new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    const timer = setTimeout(fail, 12000)
    function fail() {
      clearTimeout(timer)
      script.remove()
      reject(new Error('Google sign-in could not load. Please try again.'))
    }
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      const sdk = window.google?.accounts?.oauth2
      if (sdk) resolve(sdk)
      else fail()
    }
    document.head.append(script)
  }).catch((error) => {
    loading = undefined
    throw error
  })
  return loading
}
