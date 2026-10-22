// Only imported by the isolated production-proxy test, never by the app.
const _originalFetch = globalThis.fetch

globalThis.fetch = async (input, init) => {
  const _url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (['https://oauth2.googleapis.com/tokeninfo', 'https://openidconnect.googleapis.com/v1/userinfo'].includes(_url)) {
    const _headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined))
    const _token = _headers.get('authorization')?.replace('Bearer ', '')
    if (!_token?.startsWith('fixture-') || _token === 'fixture-invalid') return new Response('{}', { status: 401 })
    const _data = _url.endsWith('/tokeninfo')
      ? { aud: _token === 'fixture-audience' ? 'another-client' : 'test-web-client.apps.googleusercontent.com', sub: 'verified-google-id', expires_in: _token === 'fixture-expired' ? -60 : 3600, scope: 'openid email profile' }
      : { sub: _token === 'fixture-subject' ? 'different-user' : 'verified-google-id', email: 'verified@gmail.com', email_verified: _token !== 'fixture-unverified', name: 'Verified Reader', picture: 'https://example.test/avatar.png' }
    return new Response(JSON.stringify(_data), { headers: { 'Content-Type': 'application/json' } })
  }
  return _originalFetch(input, init)
}
