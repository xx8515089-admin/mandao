// Run after npm run build. Every upstream request goes to this loopback fixture.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createCipheriv, createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

test('production proxy preserves the API contract and isolates user sessions', { timeout: 30000 }, async (t) => {
  const requests: Array<{ url: string, method: string, headers: IncomingHttpHeaders, body: string }> = []
  const googleClientId = 'test-web-client.apps.googleusercontent.com'
  const encryptionKey = 'fixture-key-1234'
  const encryptionIv = 'fixture-iv-12345'
  const encrypt = (plaintext: string) => {
    const cipher = createCipheriv('aes-128-ctr', Buffer.from(encryptionKey), Buffer.from(encryptionIv))
    return Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]).toString('base64')
  }
  const contractErrors: string[] = []
  let mode = 'success'
  let renderInitUnavailable = true
  let catalogGate: Promise<void> | undefined
  const fixture = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push({ url: req.url || '/', method: req.method || '', headers: req.headers, body })
    const requestUrl = new URL(req.url || '/', 'http://fixture')
    const json = body ? JSON.parse(body) : {}
    if (req.headers.authorization === 'expired-in-flight' && requestUrl.pathname.endsWith('/user/info')) {
      await expiredSessionGate
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ code: -401, message: 'Expired' }))
      return
    }
    const legacyFields = ['account_id', 'comics_id', 'chapter_id', 'chapter_ids', 'page_size', 'search_title', 'search_genre', 'search_state', 'comics_name', 'verify_email', 'order_id']
    for (const field of legacyFields) {
      if (field === 'page_size' && requestUrl.pathname.endsWith('/api/comics/collect/list')) continue
      if (requestUrl.searchParams.has(field) || Object.hasOwn(json, field)) contractErrors.push(`${requestUrl.pathname}: legacy request field ${field}`)
    }
    if (requestUrl.pathname.endsWith('/comics/details') && !requestUrl.searchParams.has('comicsId')) contractErrors.push('details requires comicsId')
    if (requestUrl.pathname.endsWith('/chapter/details') && !requestUrl.searchParams.has('chapterId')) contractErrors.push('chapter details requires chapterId')
    if (requestUrl.pathname.endsWith('/collect/del') && !Array.isArray(json.comicsId)) contractErrors.push('collection deletion requires a comicsId array')
    if (new URL(req.url || '/', 'http://fixture').pathname.endsWith('/comics/init') && req.method !== 'GET') {
      res.writeHead(405)
      res.end('Initialization requires GET')
      return
    }
    if (mode === 'home-layouts' || mode === 'home-rank-error') {
      res.setHeader('Content-Type', 'application/json')
      const comics = Array.from({ length: 4 }, (_, index) => ({ id: index + 1, title: `Layout Comic ${index + 1}`, description: 'A story description.', genres: [] }))
      const path = new URL(req.url || '/', 'http://fixture').pathname
      if (path.endsWith('/rank') && mode === 'home-rank-error') {
        res.end(JSON.stringify({ code: 500, message: 'rank unavailable' }))
        return
      }
      const data = path.endsWith('/init')
        ? { init: [{ id: 10, title: 'Group heading', module: [
            { id: 2, style: 2, title: 'Grid', more: 1, comics },
            { id: 1, style: '1', title: '', comics },
            { id: 3, style: 1, title: 'Rail', more: 0, comics },
            { id: 4, style: 3, title: 'Ranked', comics: [{ id: 999, title: 'Wrong init rank content' }] },
            { id: 8, style: 6, title: 'Daily updates', comics: [] },
            { id: 5, style: 4, title: 'List', comics },
            { id: 6, style: 5, title: 'Wide', comics },
            { id: 7, style: 999, title: 'Unknown style', comics },
          ] },
          { id: 3, title: 'Manhwa', module: [{ id: 30, style: 1, title: null, comics: [{ id: 301, title: 'Manhwa Only Comic' }] }] },
          { id: 4, title: 'WSTN', module: [] },
          ] }
        : path.endsWith('/chapter/details')
          ? { id: 11, number: 1, title: 'First Chapter', pages: '["https://cdn.example.test/first.webp"]' }
          : path.endsWith('/details')
            ? { ...comics[0], chapters: [{ id: 11, number: 1, title: 'First Chapter', user_buy: 1 }] }
            : path.endsWith('/list')
              ? { list: comics, totality: comics.length }
              : path.endsWith('/rank')
                ? [{ id: 81, title: 'Actual Rank Comic', genres: [] }]
                : path.endsWith('/week') ? { monday: [{ id: 101, title: 'Monday Comic' }], tuesday: [{ id: 201, title: 'Tuesday Comic' }], wednesday: [], thursday: [], friday: [], saturday: [], sunday: [{ id: 701, title: 'Sunday Comic' }] } : []
      res.end(JSON.stringify({ code: 0, data }))
      return
    }
    if (mode === 'render') {
      await catalogGate
      const path = new URL(req.url || '/', 'http://fixture').pathname
      res.setHeader('Content-Type', 'application/json')
      if (path.endsWith('/init') && renderInitUnavailable) res.end(JSON.stringify({ code: 500, message: 'init unavailable' }))
      else {
        const comic = { id: 1, title: 'Fixture Comic', genres: [] }
        const data = path.endsWith('/user/info')
          ? { id: 91, nickname: 'SSR account fixture', balance: 100 }
          : path.endsWith('/init')
            ? { init: [], genre: [{ id: 1, genre: 'Romance' }] }
            : path.endsWith('/list') ? { list: [comic], totality: 1 } : []
        res.end(JSON.stringify({ code: 0, data }))
      }
      return
    }
    if (mode === 'http-error') {
      res.writeHead(503)
      res.end('unavailable')
      return
    }
    if (mode === 'html') {
      res.end('<html>gateway</html>')
      return
    }
    res.setHeader('Content-Type', 'application/json')
    if (mode === 'payment') {
      const payloads: Record<string, unknown> = {
        '/api/config/pay/way': [{ id: 1, name: 'Stripe', status: 1 }, { id: 2, name: 'Pay Pal', status: 1 }, { id: 3, name: 'Airwallex', status: 1 }, { id: 4, name: 'Apple Pay', status: 1 }],
        '/api/config/goods': {
          disposable_coin: [{ id: 11, coin: 100, award_coin: 20, cost: '9.99' }],
          coin: [],
          member: [{
            id: 21, title: 'Fixture weekly membership', week: 1, cost: '19.99',
            payName: requestUrl.searchParams.get('payName'), currency: 'USD',
            firstPeriodCost: requestUrl.searchParams.has('payName') ? '19.99' : null,
            priceFinal: requestUrl.searchParams.has('payName'), taxPending: false,
          }],
        },
        '/payment/subscription/list': { active: [{ orderId: 'member-fixture', memberId: 21, name: 'Fixture active membership', payName: 'Stripe', status: 1, autoRenew: 1, canCancel: 1, canRefund: 1, refundMethod: 2 }], inactive: [] },
        '/payment/subscription/plan/change/list': {
          currentMemberId: 21, selectedMemberId: 22, canChange: 1, changeScheduled: 1, changeStatus: 2, effectiveDate: '2026-12-17',
          plans: [{ memberId: 21, title: 'Fixture weekly membership', periodWeeks: 1, canSelect: 0 }, { memberId: 22, title: 'Fixture quarterly membership', periodWeeks: 12, priceText: '$49.99', canSelect: 1 }],
        },
        '/payment/subscription/price/list': [
          { id: 21, payName: 'Stripe', currency: 'USD', week: 1, firstPeriodCost: 6.99, renewalCost: 19.99, priceFinal: true },
          { id: 22, payName: 'Stripe', currency: 'USD', week: 12, firstPeriodCost: 37.8, renewalCost: 83.99, priceFinal: true },
        ],
        '/api/comics/collect/list': { list: [{ id: 6376, title: 'Saved fixture' }], totality: 31 },
        '/payment/subscription/refund/list': [{ id: 1, requestNo: 'refund-fixture', orderId: 'member-fixture', status: 0, refundAmount: 19.99 }],
      }
      const entry = Object.entries(payloads).find(([path]) => requestUrl.pathname.endsWith(path))
      if (entry) {
        res.end(JSON.stringify({ code: 0, data: entry[1] }))
        return
      }
    }
    if (mode.startsWith('encrypted-')) {
      const payload = mode === 'encrypted-login'
        ? { code: 0, data: { authorization: 'encrypted-login-token', info: { id: 91, nickname: 'Encrypted reader', authorization: 'nested-token-must-not-leak' } } }
        : mode === 'encrypted-business-error'
          ? { code: -401, message: 'Encrypted sign-in required', data: null }
          : mode === 'encrypted-sql-error'
            ? { code: 500, message: 'Encrypted SQL secret details', data: null }
            : mode === 'encrypted-invalid-envelope'
              ? { data: [] }
              : { code: 0, data: { list: [{ id: 9, title: 'Encrypted comic' }], totality: 1 }, requestRejected: true }
      const ciphertext = mode === 'encrypted-malformed'
        ? '!not-base64!'
        : encrypt(mode === 'encrypted-invalid-json' ? 'private fixture, not JSON' : JSON.stringify(payload))
      res.end(JSON.stringify(ciphertext))
      return
    }
    if (mode === 'expired') {
      res.end(JSON.stringify({ code: -401, message: 'Expired' }))
      return
    }
    if (mode === 'chapter-locked' || mode === 'insufficient-coins') {
      res.end(JSON.stringify({ code: mode === 'chapter-locked' ? -101 : -102, message: mode, data: null }))
      return
    }
    if (mode === 'upstream-conflict') {
      res.end(JSON.stringify({ code: -409, message: 'Upstream conflict', data: null, requestRejected: true }))
      return
    }
    if (mode === 'sql-error') {
      res.end(JSON.stringify({ code: 500, msg: 'SQL secret details' }))
      return
    }
    if (mode === 'delete-failed') {
      res.end(JSON.stringify({ code: 0, data: false }))
      return
    }
    if (requestUrl.pathname.endsWith('/coinRecord/list') || requestUrl.pathname.endsWith('/orderRecord/list')) {
      const page = Number(requestUrl.searchParams.get('page'))
      const pageSize = Number(requestUrl.searchParams.get('pageSize'))
      const all = Array.from({ length: 45 }, (_, index) => ({ id: index + 1, recordInfo: `Fixture coin record ${index + 1}`, coin: '-50', balance: '100', createdAt: '2026-06-17', orderId: `fixture-order-${index + 1}`, money: 9.99, status: 1, type: index % 3 === 0 ? 3 : index % 3 === 1 ? 1 : 2, isRefund: index === 2 ? 1 : 0 }))
      res.end(JSON.stringify({ code: 0, data: { records: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, page, pageSize } }))
      return
    }
    const info = { id: 91, nickname: 'Test Reader', accountId: 'fixture@example.test', verifyEmail: 'verified@example.test', balance: 200, memberDate: '2026-12-31' }
    const data = requestUrl.pathname.endsWith('/user/register')
      ? (json.type === 'google' ? { Authorization: 'test-google-token', info: { ...info, authorization: 'must-not-leak' } } : { authorization: 'test-raw-token', info })
      : requestUrl.pathname.endsWith('/user/queryExist')
        ? { status: 1, emailRegisterStatus: 0, tripartiteEmailBindStatus: 0 }
        : requestUrl.pathname.endsWith('/user/info')
          ? info
          : requestUrl.pathname.endsWith('/signin/init')
            ? { rewards: [{ continuousSignin: 1, award: 10, type: 1 }], signinInfo: { todaySignin: true, continuousSignin: 1 } }
            : requestUrl.pathname.endsWith('/chapter/calculate')
              ? { balance: null, consume_icon_amount: 30, chapter_count: 2, discount: 0 }
              : req.method === 'POST' ? true : { list: [], totality: 0 }
    res.end(JSON.stringify({ code: 0, data }))
  })
  fixture.listen(0, '127.0.0.1')
  await once(fixture, 'listening')
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = (probe.address() as AddressInfo).port
  await new Promise(resolve => probe.close(resolve))
  const child = spawn(process.execPath, ['--import', './tests/helpers/google-api-fixture.mjs', '.output/server/index.mjs'], {
    cwd: process.cwd(), windowsHide: true,
    env: { ...process.env, NITRO_HOST: '127.0.0.1', NITRO_PORT: String(port), NUXT_BACKEND_BASE: `http://127.0.0.1:${(fixture.address() as AddressInfo).port}/comics-project`, NUXT_BACKEND_ENCRYPTION_KEY: encryptionKey, NUXT_BACKEND_ENCRYPTION_IV: encryptionIv, NUXT_PACKAGE_NAME: 'test.product', NUXT_CHANNEL_ID: 'test-channel', NUXT_PUBLIC_USE_MOCK: 'false', NUXT_PUBLIC_GOOGLE_CLIENT_ID: googleClientId },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let logs = ''
  child.stdout.on('data', (chunk) => {
    logs += chunk
  })
  child.stderr.on('data', (chunk) => {
    logs += chunk
  })
  t.after(async () => {
    child.kill()
    await new Promise(resolve => fixture.close(resolve))
  })
  const base = `http://127.0.0.1:${port}`
  let ready = false
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      if ((await fetch(`${base}/api/session`)).ok) {
        ready = true
        break
      }
    }
    catch { /* Server is still booting. */ }
    await delay(100)
  }
  assert.ok(ready, logs)
  const worker = await fetch(`${base}/sw.js`)
  assert.equal(worker.status, 200)
  assert.match(worker.headers.get('content-type')!, /javascript/)
  assert.match(worker.headers.get('cache-control')!, /no-store/)
  assert.equal(worker.headers.get('service-worker-allowed'), '/')
  assert.match(await worker.text(), /const BUILD_VERSION = "[a-f0-9-]+"/)
  const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json()
  assert.equal(manifest.display, 'standalone')
  for (const path of ['/offline.html', '/offline.js', '/favicon.svg', '/icons/apple-touch-icon.png', ...manifest.icons.map((icon: { src: string }) => icon.src)]) {
    assert.equal((await fetch(`${base}${path}`)).status, 200, `PWA asset ${path}`)
  }
  const meHtml = await (await fetch(`${base}/me`)).text()
  assert.match(meHtml, /rel="manifest"[^>]+manifest.webmanifest/)
  assert.ok(!meHtml.includes(encryptionKey) && !meHtml.includes(encryptionIv), 'server decryption secrets must not appear in rendered public config')
  const call = (path: string, options?: RequestInit) => fetch(`${base}/api/backend${path}`, options)
  mode = 'encrypted-success'
  const encryptedList = await call('/api/comics/list?page=1&pageSize=1')
  assert.equal(encryptedList.status, 200)
  assert.deepEqual(await encryptedList.json(), { code: 0, data: { list: [{ id: 9, title: 'Encrypted comic' }], totality: 1 } }, 'decrypted responses still remove upstream requestRejected claims')
  mode = 'encrypted-login'
  const encryptedLogin = await call('/api/user/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify({ type: 'email', accountId: 'fixture@example.test', password: 'fixture-only' }) })
  assert.equal(encryptedLogin.status, 200)
  assert.match(encryptedLogin.headers.get('set-cookie')!, /mando-session=encrypted-login-token/)
  assert.match(encryptedLogin.headers.get('set-cookie')!, /HttpOnly/i)
  const encryptedLoginBody = await encryptedLogin.text()
  assert.doesNotMatch(encryptedLoginBody, /encrypted-login-token|nested-token-must-not-leak/)
  assert.equal(JSON.parse(encryptedLoginBody).data.sessionKey, createHash('sha256').update('encrypted-login-token').digest('hex'))
  mode = 'encrypted-business-error'
  const encryptedError = await call('/api/user/info')
  assert.equal(encryptedError.status, 200)
  assert.deepEqual(await encryptedError.json(), { code: -401, message: 'Encrypted sign-in required', data: null })
  mode = 'encrypted-sql-error'
  assert.deepEqual(await (await call('/api/comics/genre')).json(), { code: 500, message: 'Service temporarily unavailable. Please try again later.', data: null })
  for (const invalidMode of ['encrypted-malformed', 'encrypted-invalid-json', 'encrypted-invalid-envelope']) {
    mode = invalidMode
    const response = await call('/api/comics/genre')
    assert.equal(response.status, 502)
    const errorBody = await response.text()
    assert.match(errorBody, /Invalid backend response/)
    assert.doesNotMatch(errorBody, /fixture-key-1234|fixture-iv-12345|private fixture|!not-base64!/, 'decryption failures must not expose secrets or upstream content')
  }
  mode = 'success'
  assert.equal((await fetch(`${base}/api/auth/google/challenge`, { method: 'POST', headers: { Origin: 'https://foreign.example' } })).status, 403)
  const challenge = await fetch(`${base}/api/auth/google/challenge`, { method: 'POST', headers: { Origin: base } })
  const googleCookie = challenge.headers.get('set-cookie')!.split(';')[0]!
  assert.match(challenge.headers.get('set-cookie')!, /HttpOnly/i)
  const { nonce } = await challenge.json()
  const googleHeaders = { 'Content-Type': 'application/json', 'Origin': base, 'Cookie': googleCookie, 'X-UUID': 'guest.fixture' }
  const googleAuth = (body: Record<string, unknown>, headers = googleHeaders, query = '') => fetch(`${base}/api/auth/google${query}`, { method: 'POST', headers, body: JSON.stringify(body) })
  const beforeRejectedGoogle = requests.length
  assert.equal((await call('/api/user/register', { method: 'POST', headers: googleHeaders, body: JSON.stringify({ type: 'google', accessToken: 'fixture-valid', nonce }) })).status, 400)
  assert.equal((await googleAuth({ accessToken: 'fixture-valid', nonce }, { ...googleHeaders, Origin: 'https://foreign.example' })).status, 403)
  assert.equal(requests.length, beforeRejectedGoogle, 'Google identity must enter through the same-origin auth route')
  for (const accessToken of ['fixture-invalid', 'fixture-audience', 'fixture-expired', 'fixture-subject', 'fixture-unverified']) {
    const beforeGoogle = requests.length
    assert.equal((await googleAuth({ accessToken, nonce, accountId: 'forged-id', email: 'forged@example.test' })).status, 401)
    assert.equal(requests.length, beforeGoogle, 'invalid Google credentials must never reach registration')
  }
  assert.equal((await googleAuth({ accessToken: 'fixture-valid', nonce: 'wrong-nonce' })).status, 401)
  const googleLogin = await googleAuth({ accessToken: 'fixture-valid', nonce, accountId: 'forged-id', email: 'forged@example.test', channelId: 'promo', click_id: 'click-42', pixel_id: 'pixel-7' }, googleHeaders, '?accountId=forged-id&email=forged@example.test')
  assert.equal(googleLogin.status, 200)
  assert.deepEqual(JSON.parse(requests.at(-1)!.body), { type: 'google', uuid: 'guest.fixture', accountId: 'verified-google-id', email: 'verified@gmail.com', nickname: 'Verified Reader', profile: 'https://example.test/avatar.png', channelId: 'promo', click_id: 'click-42', pixel_id: 'pixel-7' })
  assert.equal(new URL(requests.at(-1)!.url, base).searchParams.has('accountId'), false)
  assert.match(googleLogin.headers.get('set-cookie')!, /mando-session=test-google-token/)
  const googleResult = await googleLogin.json()
  assert.equal(googleResult.data.Authorization, undefined)
  assert.equal(googleResult.data.info.authorization, undefined)
  assert.equal(googleResult.data.sessionKey, createHash('sha256').update('test-google-token').digest('hex'))
  assert.equal((await googleAuth({ accessToken: 'fixture-valid', nonce }, { ...googleHeaders, Cookie: '' })).status, 401)
  const guestFeedback = { email: 'guest@example.test', content: 'Fixture guest feedback only' }
  const emailQuery = { email: 'fixture@example.test' }
  const emailStatus = await call('/api/user/queryExist', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify(emailQuery) })
  assert.deepEqual((await emailStatus.json()).data, { status: 1, emailRegisterStatus: 0, tripartiteEmailBindStatus: 0 })
  assert.deepEqual(JSON.parse(requests.at(-1)!.body), emailQuery)
  assert.equal(requests.at(-1)!.headers.authorization, undefined)
  const guestResult = await call('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify(guestFeedback) })
  assert.equal((await guestResult.json()).data, true)
  assert.deepEqual(JSON.parse(requests.at(-1)!.body), guestFeedback)
  assert.equal(requests.at(-1)!.headers.authorization, undefined)
  const login = await call('/api/user/register', { method: 'POST', headers: { 'X-UUID': 'guest.fixture', 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify({ type: 'email', accountId: 'fixture@example.test', password: 'fixture-only' }) })
  assert.equal(login.status, 200)
  assert.equal(JSON.parse(requests.at(-1)!.body).uuid, 'guest.fixture')
  assert.equal(requests.at(-1)!.headers['x-uuid'], 'guest.fixture')
  const cookie = login.headers.get('set-cookie')!
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /SameSite=Lax/i)
  const auth = cookie.split(';')[0]!
  const loginData = (await login.json()).data
  const sessionKey = loginData.sessionKey
  const authHeaders = { 'Cookie': auth, 'X-Mando-Session': sessionKey }
  assert.equal(sessionKey, createHash('sha256').update('test-raw-token').digest('hex'))
  assert.deepEqual(await (await fetch(`${base}/api/session`, { headers: { Cookie: auth } })).json(), { authenticated: true, sessionKey })
  assert.deepEqual(await (await fetch(`${base}/api/session`)).json(), { authenticated: false, sessionKey: null })
  assert.equal(loginData.authorization, undefined, 'raw token must only be stored in the HttpOnly cookie')
  assert.equal(loginData.info.memberDate, '2026-12-31')
  assert.equal(loginData.info.verifyEmail, 'verified@example.test')
  assert.equal(requests.at(-1)!.headers['x-package-name'], 'test.product')
  assert.equal(requests.at(-1).headers.device, 'web')
  assert.equal(requests.at(-1).headers['r-18'], '0')
  assert.equal(requests.at(-1).headers['x-channel-id'], 'test-channel')
  assert.equal(requests.at(-1).headers.channelid, 'test-channel')
  assert.ok(!requests.at(-1).url.includes('/comics-planet'))

  for (const [preference, expected] of [['true', '1'], ['false', '0'], ['invalid', '0']]) {
    await call('/api/comics/rank', { headers: { Cookie: `mando-nsfw=${preference}` } })
    assert.equal(requests.at(-1)!.headers['r-18'], expected)
  }

  const quoted = await call('/api/comics/chapter/calculate?comicsId=10&chapterIds=201&chapterIds=209&comics_language=pt', { headers: { Cookie: auth } })
  assert.equal(quoted.status, 200)
  assert.equal(requests.at(-1).headers.authorization, 'test-raw-token')
  const url = new URL(requests.at(-1).url, 'http://fixture')
  assert.deepEqual(url.searchParams.getAll('chapterIds'), ['201', '209'])
  assert.equal(url.searchParams.get('comics_language'), 'pt')
  assert.equal((await quoted.json()).data.consume_icon_amount, 30, 'response VO keeps its documented snake_case fields')
  assert.match(quoted.headers.get('cache-control')!, /no-store/)

  await call('/api/comics/collect/save?channelId=wrong-channel&device=apple&comics_language=ja&comicsLanguage=de&r18=1', { method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify({ comicsId: 6376, channelId: 'wrong-channel', channel_id: 'wrong-channel', device: 'apple', comics_language: 'fr', comicsLanguage: 'de', r18: 1 }) })
  assert.deepEqual(JSON.parse(requests.at(-1).body), { comicsId: 6376 })
  const contextUrl = new URL(requests.at(-1).url, 'http://fixture')
  assert.equal(contextUrl.searchParams.get('channelId'), 'test-channel')
  assert.equal(contextUrl.searchParams.get('comics_language'), 'ja')
  assert.equal(contextUrl.searchParams.has('device'), false)
  assert.equal(contextUrl.searchParams.has('comicsLanguage'), false)
  assert.equal(contextUrl.searchParams.has('r18'), false)
  assert.equal(requests.at(-1).headers.device, 'web')
  const signin = await (await call('/api/activity/signin/init', { headers: { Cookie: auth } })).json()
  assert.equal(signin.data.signinInfo.todaySignin, true)
  assert.equal(signin.data.rewards[0].continuousSignin, 1)
  const comments = await call('/api/comics/comment/list?comicsId=6376&page=1&pageSize=20')
  assert.equal(comments.status, 200)
  assert.deepEqual((await comments.json()).data, { list: [], totality: 0 })
  const commentQuery = new URL(requests.at(-1)!.url, 'http://fixture').searchParams
  assert.equal(commentQuery.get('comicsId'), '6376')
  assert.equal(commentQuery.get('pageSize'), '20')
  for (const [path, body] of [
    ['/api/comics/collect/del', { comicsId: [6376, 6377] }],
    ['/api/comics/chapter/buy', { chapterId: 236974 }],
    ['/api/comics/comment/save', { comicsId: 6376, score: 4 }],
    ['/api/comics/comment/save', { comicsId: 6376, comment: 'Fixture comment only', anonymity: 0 }],
    ['/api/user/bindEmail', { verifyEmail: 'fixture@example.test', code: '123456' }],
    ['/api/user/sendVerifyCode', { email: 'fixture@example.test' }],
    ['/api/user/resetEmailPassword', { email: 'fixture@example.test', password: 'fixture-password', code: '123456' }],
    ['/payment/subscription/cancel', { orderId: 'fixture-order' }],
    ['/api/payment/coin', { coinId: 11, payName: 'Pay Pal', targetUrl: `${base}/payment/result`, cancelUrl: `${base}/payment/result?cancelled=1` }],
    ['/api/payment/member', { memberId: 21, payName: 'Stripe', expectedAmount: '9.990', discounts: '1', targetUrl: `${base}/payment/result`, cancelUrl: `${base}/payment/result?cancelled=1` }],
    ['/payment/subscription/refund/apply', { orderId: 'fixture-order', reason: 'Accidental purchase' }],
    ['/api/feedback', { email: 'edited@example.test', content: 'Fixture order feedback only', orderId: '0009007199254740993' }],
  ] as const) {
    const result = await call(path, { method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify(body) })
    assert.equal(result.status, 200)
    assert.deepEqual(JSON.parse(requests.at(-1).body), body)
  }
  const before = requests.length
  assert.equal((await call('/api/comics/collect/save', { method: 'POST', headers: { Origin: 'https://foreign.example' } })).status, 403)
  assert.equal((await (await call('/api/user/logout', { method: 'POST' })).json()).code, -401)
  assert.equal((await call('/api/user/logout', { headers: { Cookie: auth } })).status, 404)
  assert.equal((await call('/api/user/logout', { method: 'POST', headers: { Cookie: auth, Origin: 'https://foreign.example' } })).status, 403)
  assert.equal((await call('/internal/v1/auth/resolve')).status, 404)
  assert.equal((await call('/api/comics/genre', { method: 'POST' })).status, 404)
  assert.equal((await call('/api/comics/init', { method: 'POST' })).status, 404)
  assert.equal(requests.length, before)

  const signedOut = await fetch(`${base}/api/session`, { method: 'DELETE', headers: { ...authHeaders, Origin: base } })
  assert.equal((await signedOut.json()).authenticated, false)
  assert.match(signedOut.headers.get('set-cookie')!, /Max-Age=0/i)
  assert.equal(requests.length, before, 'ordinary sign-out must never call account deletion')

  mode = 'delete-failed'
  const failedDeletion = await call('/api/user/logout', { method: 'POST', headers: { ...authHeaders, Origin: base } })
  assert.equal((await failedDeletion.json()).data, false)
  assert.equal(failedDeletion.headers.get('set-cookie'), null, 'failed deletion must preserve the session')
  mode = 'success'
  const deleted = await call('/api/user/logout', { method: 'POST', headers: { ...authHeaders, Origin: base } })
  assert.equal((await deleted.json()).data, true)
  assert.equal(deleted.headers.get('set-cookie'), null, 'a delayed account-deletion response cannot erase a newer login; the current client explicitly clears its matching session')
  assert.equal(requests.at(-1)!.method, 'POST')
  assert.equal(requests.at(-1)!.headers.authorization, 'test-raw-token')
  assert.equal(requests.at(-1)!.body, '', 'account deletion needs no body')

  const historyStart = requests.length
  const coinHistory = await fetch(`${base}/account/coins`, { headers: { Cookie: auth } })
  const historyHtml = await coinHistory.text()
  assert.equal(coinHistory.status, 200)
  assert.equal([...historyHtml.matchAll(/class="coin-record"/g)].length, 20, 'coin history renders its first page of record cards')
  assert.match(historyHtml, /Fixture coin record 20/)
  assert.match(historyHtml, /data-testid="infinite-loader"/)
  assert.doesNotMatch(historyHtml, /aria-label="Pages"/)
  assert.doesNotMatch(historyHtml, /href="\/recharge\?type=coin"/, 'coin history has no recharge action in its header')
  const coinRequests = requests.slice(historyStart).filter(req => req.url.includes('/coinRecord/list?'))
  assert.equal(coinRequests.length, 1, 'rendering history requests only its first page')
  assert.equal(new URL(coinRequests[0]!.url, base).searchParams.get('page'), '1')
  assert.equal(new URL(coinRequests[0]!.url, base).searchParams.get('pageSize'), '20')
  const nextHistory = await call('/user/coinRecord/list?page=2&pageSize=20', { headers: { Cookie: auth } })
  const nextRecords = (await nextHistory.json()).data
  assert.equal(nextRecords.records[0].id, 21)
  assert.equal(nextRecords.records.length, 20)
  assert.equal(nextRecords.total, 45)
  const ordersHtml = await (await fetch(`${base}/account/orders`, { headers: { Cookie: auth } })).text()
  assert.match(ordersHtml, /aria-label="Pages"/, 'order history retains its existing page navigation')
  const visibleOrders = ordersHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  assert.equal([...visibleOrders.matchAll(/class="order-record"/g)].length, 13, 'only comic coin and membership orders render, while pagination retains the server total')
  assert.match(visibleOrders, /Refunded/, 'a refunded order is labelled as refunded instead of paid')
  assert.doesNotMatch(visibleOrders, /fixture-order-1(?:\s|<)/, 'other business orders are excluded')

  mode = 'payment'
  const checkoutStart = requests.length
  const rechargeHtml = await (await fetch(`${base}/recharge`)).text()
  assert.match(rechargeHtml, /Pay Pal/)
  assert.match(rechargeHtml, /Airwallex/)
  assert.match(rechargeHtml, /Bonus included/)
  assert.match(rechargeHtml, /Subscription and Billing Overview/)
  assert.match(rechargeHtml, /Non-Refundable Coin Purchases/)
  assert.doesNotMatch(rechargeHtml, /Before you pay/)
  assert.doesNotMatch(rechargeHtml, /class="purchase-way[^>]*>[^]*?Apple Pay[^]*?<\/label>/)
  const goodsRequest = requests.slice(checkoutStart).find(req => req.url.includes('/api/config/goods?'))!
  assert.equal(new URL(goodsRequest.url, base).searchParams.get('discounts'), '0', 'rendering checkout never claims a discount')
  assert.equal(goodsRequest.headers.device, 'web')
  const quotedCatalog = await (await call('/api/config/goods?discounts=0&payName=Pay%20Pal', { headers: authHeaders })).json()
  assert.equal(quotedCatalog.data.member[0].firstPeriodCost, '19.99')
  const quoteRequest = requests.at(-1)!
  assert.equal(new URL(quoteRequest.url, base).searchParams.get('payName'), 'Pay Pal')
  assert.equal(quoteRequest.headers.authorization, 'test-raw-token')
  assert.equal(quoteRequest.headers.channelid, 'test-channel')
  const beforeClaim = requests.length
  for (const catalog of ['/api/config/goods', '/payment/subscription/price/list']) {
    assert.equal((await (await call(`${catalog}?discounts=1`)).json()).code, -401)
    assert.equal((await (await call(`${catalog}?discounts=1`, { headers: { Cookie: auth } })).json()).code, -409)
  }
  assert.equal(requests.length, beforeClaim)
  const claimedCatalog = await (await call('/api/config/goods?discounts=1&payName=Pay%20Pal', { headers: authHeaders })).json()
  assert.equal(claimedCatalog.code, 0)
  assert.equal(new URL(requests.at(-1)!.url, base).searchParams.get('discounts'), '1')
  const subscriptionHtml = await (await fetch(`${base}/account/subscription`, { headers: { Cookie: auth } })).text()
  assert.match(subscriptionHtml, /Fixture active membership/)
  assert.match(subscriptionHtml, /Fixture quarterly membership/)
  assert.match(subscriptionHtml, /Request refund/)
  assert.match(subscriptionHtml, /Refund requested/)
  assert.match(subscriptionHtml, /Plan change scheduled/)
  assert.ok(!subscriptionHtml.includes('class="purchase-panel'), 'the management page does not repeat the recharge cards')
  assert.ok(subscriptionHtml.includes('href="/recharge?type=member"'), 'management opens the styled recharge page to choose a plan')
  assert.ok(!subscriptionHtml.includes('name="subscription-plan"'), 'management no longer renders a second plan selector')
  const signedInMeHtml = await (await fetch(`${base}/me`, { headers: { Cookie: auth } })).text()
  assert.ok(signedInMeHtml.includes('href="/recharge?type=member"'), 'View plans opens the recharge layout')
  assert.ok(signedInMeHtml.includes('href="/account/subscription"'), 'membership management remains separately reachable')
  const libraryStart = requests.length
  const libraryHtml = await (await fetch(`${base}/bookshelf`, { headers: { Cookie: auth } })).text()
  const collectionRequest = requests.slice(libraryStart).find(req => req.url.includes('/api/comics/collect/list?'))!
  assert.equal(new URL(collectionRequest.url, base).searchParams.get('page_size'), '21')
  assert.ok(/Saved\s*<span\b[^>]*>31<\/span>/.test(libraryHtml), 'the initial Saved badge shows the server total')
  const memberHtml = await (await fetch(`${base}/recharge?type=member`, { headers: { Cookie: auth } })).text()
  const visibleMember = memberHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  assert.match(visibleMember, /ManDao offers VIP Membership/)
  assert.match(visibleMember, /Account Plan Controls/)
  assert.ok(visibleMember.includes('$83.99') && visibleMember.includes('12 weeks'), 'the target plan displays the renewal quote and billing cycle')
  assert.ok(!/Current plan|Scheduled|Refund requests/.test(visibleMember), 'subscription status stays on the management page')
  assert.ok(!/\$37\.80|Pay Now/.test(visibleMember), 'existing subscribers do not see first payment pricing or the purchase button')
  assert.equal(requests.findLast(req => req.url.includes('/payment/subscription/refund/list?'))!.headers.authorization, 'test-raw-token')
  mode = 'success'

  mode = 'expired'
  const expired = await call('/api/user/info', { headers: { Cookie: auth } })
  assert.equal((await expired.json()).code, -401)
  assert.equal(expired.headers.get('set-cookie'), null, 'business rejections cannot erase a possibly newer login cookie')

  mode = 'success'
  let releaseExpired!: () => void
  const expiredSessionGate = new Promise<void>((resolve) => {
    releaseExpired = resolve
  })
  const oldSessionRequest = call('/api/user/info', { headers: { Cookie: 'mando-session=expired-in-flight' } })
  let newerLogin!: Response
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (requests.some(request => request.headers.authorization === 'expired-in-flight')) break
      await delay(10)
    }
    assert.ok(requests.some(request => request.headers.authorization === 'expired-in-flight'), 'old session request must reach the backend before the new login')
    newerLogin = await call('/api/user/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify({ type: 'email', accountId: 'fixture@example.test', password: 'fixture-only' }) })
    assert.equal(newerLogin.status, 200)
    assert.match(newerLogin.headers.get('set-cookie')!, /mando-session=test-raw-token/)
  }
  finally { releaseExpired() }
  const rejectedOldSession = await oldSessionRequest
  assert.equal((await rejectedOldSession.json()).code, -401)
  assert.equal(rejectedOldSession.headers.get('set-cookie'), null, 'a late old-session response must preserve the newly issued cookie')
  const currentSession = await call('/api/user/info', { headers: { Cookie: newerLogin.headers.get('set-cookie')!.split(';')[0]! } })
  assert.equal((await currentSession.json()).data.id, 91)
  assert.equal(requests.at(-1)!.headers.authorization, 'test-raw-token')

  for (const [cookie, expectedToken] of [[auth, 'test-raw-token'], ['mando-session=other-account', 'other-account'], ['', undefined]] as const) {
    const response = await call('/payment/orderQuery?orderId=fixture-order', { headers: { Cookie: cookie, Authorization: 'forged-browser-header' } })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('cache-control')!, /private, no-store/)
    assert.equal(requests.at(-1)!.headers.authorization, expectedToken, 'payment checks must use only the requesting session cookie, never caller-supplied Authorization')
  }

  const otherCookie = 'mando-session=other-account'
  const otherSessionKey = createHash('sha256').update('other-account').digest('hex')
  const guardedWrites = [
    ['/api/payment/member', { memberId: 21, payName: 'Stripe' }],
    ['/api/payment/coin', { coinId: 11, payName: 'Stripe' }],
    ['/payment/subscription/refund/apply', { orderId: 'fixture-order', reason: 'Accidental purchase' }],
    ['/api/comics/chapter/buy', { chapterId: 236974 }],
    ['/payment/member', { memberId: 1, payName: 'Fixture' }],
    ['/payment/coin', { coinId: 1, payName: 'Fixture' }],
    ['/payment/subscription/cancel', { orderId: 'fixture-order' }],
    ['/api/user/bindEmail', { verifyEmail: 'fixture@example.test', code: '123456' }],
    ['/api/user/logout', undefined],
    ['/api/comics/collect/save', { comicsId: 6376 }],
    ['/api/comics/collect/del', { comicsId: [6376] }],
    ['/api/comics/comment/save', { comicsId: 6376, score: 4 }],
    ['/api/activity/signin/signin', undefined],
  ] as const
  for (const [path, body] of guardedWrites) {
    for (const suppliedKey of [sessionKey, undefined]) {
      const beforeMismatch = requests.length
      const response = await call(path, {
        method: 'POST',
        headers: { 'Cookie': otherCookie, 'Origin': base, 'Content-Type': 'application/json', ...(suppliedKey ? { 'X-Mando-Session': suppliedKey } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      })
      const rejection = await response.json()
      assert.equal(rejection.code, -409, `${path}: a missing or stale page session must be rejected`)
      assert.equal(rejection.requestRejected, true, 'only a rejection before forwarding proves the write was not sent')
      assert.equal(response.headers.get('set-cookie'), null)
      assert.equal(requests.length, beforeMismatch, `${path}: another tab's cookie must never cause the old tab's action to reach the backend`)
    }
    const response = await call(path, {
      method: 'POST',
      headers: { 'Cookie': otherCookie, 'X-Mando-Session': otherSessionKey, 'Origin': base, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    assert.equal((await response.json()).code, 0, `${path}: the current cookie and matching page session are accepted`)
    assert.equal(requests.at(-1)!.headers.authorization, 'other-account')
    assert.equal(requests.at(-1)!.headers['x-mando-session'], undefined, 'the browser fingerprint is not a backend credential')
  }
  const beforeSessionGuards = requests.length
  const staleQuery = await call('/payment/orderQuery?orderId=fixture-order', { headers: { 'Cookie': otherCookie, 'X-Mando-Session': sessionKey } })
  assert.equal((await staleQuery.json()).code, -409, 'a stale tab cannot inspect another account payment')
  const identityWithoutCookie = await call('/api/comics/chapter/buy', { method: 'POST', headers: { 'X-Mando-Session': sessionKey, 'Origin': base, 'Content-Type': 'application/json' }, body: JSON.stringify({ chapterId: 236974 }) })
  assert.equal((await identityWithoutCookie.json()).code, -401, 'the fingerprint alone grants no authentication')
  for (const suppliedKey of [sessionKey, undefined]) {
    const staleLogout = await fetch(`${base}/api/session`, { method: 'DELETE', headers: { Cookie: otherCookie, Origin: base, ...(suppliedKey ? { 'X-Mando-Session': suppliedKey } : {}) } })
    const rejection = await staleLogout.json()
    assert.equal(rejection.code, -409)
    assert.equal(rejection.requestRejected, true)
    assert.equal(staleLogout.headers.get('set-cookie'), null, 'an old tab cannot delete a newer login cookie')
  }
  assert.equal(requests.length, beforeSessionGuards)
  const currentLogout = await fetch(`${base}/api/session`, { method: 'DELETE', headers: { 'Cookie': otherCookie, 'X-Mando-Session': otherSessionKey, 'Origin': base } })
  assert.deepEqual(await currentLogout.json(), { authenticated: false, sessionKey: null })
  assert.match(currentLogout.headers.get('set-cookie')!, /Max-Age=0/i)

  mode = 'upstream-conflict'
  const forwardedConflict = await call('/api/comics/chapter/buy', { method: 'POST', headers: { ...authHeaders, 'Origin': base, 'Content-Type': 'application/json' }, body: JSON.stringify({ chapterId: 236974 }) })
  const conflict = await forwardedConflict.json()
  assert.equal(conflict.code, -409)
  assert.equal(conflict.requestRejected, undefined, 'upstream errors cannot claim a purchase was never forwarded')

  mode = 'chapter-locked'
  assert.equal((await (await call('/api/comics/chapter/details?chapterId=236974', { headers: { 'Cookie': auth, 'X-UUID': 'guest.fixture' } })).json()).code, -101)
  assert.equal(requests.at(-1)!.headers['x-uuid'], 'guest.fixture')
  assert.ok(requests.at(-1)!.headers.authorization)
  mode = 'insufficient-coins'
  assert.equal((await (await call('/api/comics/chapter/buy', { method: 'POST', headers: { ...authHeaders, 'Origin': base, 'Content-Type': 'application/json' }, body: JSON.stringify({ chapterId: 236974 }) })).json()).code, -102)

  mode = 'sql-error'
  assert.doesNotMatch(await (await call('/api/comics/genre')).text(), /SQL secret/)
  mode = 'html'
  assert.equal((await call('/api/comics/genre')).status, 502)
  mode = 'http-error'
  for (const [path, body] of [
    ['/api/feedback', {}],
    ['/api/comics/chapter/buy', { chapterId: 236974 }],
    ['/payment/member', { memberId: 1, payName: 'Fixture' }],
    ['/payment/coin', { coinId: 1, payName: 'Fixture' }],
  ] as const) {
    const failuresBefore = requests.length
    assert.equal((await call(path, { method: 'POST', headers: { ...authHeaders, 'Origin': base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, 502)
    assert.equal(requests.length - failuresBefore, 1, `${path}: writes must never retry automatically`)
  }

  // Hold all upstream responses. Each independent request must start before
  // any response is released, so serial SSR waterfalls cannot pass this check.
  mode = 'render'
  const catalogPagesStart = requests.length
  for (const [page, authenticated, expected] of [
    ['/', false, ['/api/comics/init', '/api/comics/rank']],
    ['/genres', false, ['/api/comics/init', '/api/comics/list']],
    ['/', true, ['/api/user/info', '/api/comics/init', '/api/comics/rank']],
  ] as const) {
    renderInitUnavailable = page === '/'
    let release!: () => void
    catalogGate = new Promise<void>((resolve) => {
      release = resolve
    })
    const start = requests.length
    const rendered = fetch(`${base}${page}`, { headers: authenticated ? { Cookie: 'mando-session=ssr-account-fixture' } : {} })
    try {
      for (let attempt = 0; attempt < 200; attempt++) {
        if (expected.every(path => requests.slice(start).some(req => req.url.startsWith(`/comics-project${path}?`)))) break
        await delay(10)
      }
      for (const path of expected) assert.ok(requests.slice(start).some(req => req.url.startsWith(`/comics-project${path}?`)), `${page}: ${path} must start without waiting for other data`)
      if (page === '/') assert.ok(!requests.slice(start).some(req => req.url.startsWith('/comics-project/api/comics/list?')), 'home only requests fallback content after initialization fails')
    }
    finally { release() }
    const response = await rendered
    assert.equal(response.status, 200)
    assert.match(await response.text(), /Fixture Comic/)
    const lists = requests.slice(start).filter(req => req.url.startsWith('/comics-project/api/comics/list?'))
    assert.equal(lists.length, 1, `${page}: fetch the filtered or fallback list once`)
    assert.equal(lists[0]!.headers.authorization, authenticated ? 'ssr-account-fixture' : undefined)
    for (const path of expected) {
      const matching = requests.slice(start).filter(req => req.url.startsWith(`/comics-project${path}?`))
      assert.equal(matching.length, 1, `${page}: preloading must not duplicate ${path}`)
      assert.equal(matching[0]!.headers.authorization, authenticated ? 'ssr-account-fixture' : undefined, 'each SSR request keeps its own authentication context')
    }
  }
  renderInitUnavailable = false
  const namedGenreStart = requests.length
  const namedGenre = await fetch(`${base}/genres?genre=Romance`)
  assert.match(await namedGenre.text(), /Fixture Comic/)
  const filteredList = requests.findLast(req => req.url.startsWith('/comics-project/api/comics/list?'))!
  assert.equal(new URL(filteredList.url, 'http://fixture').searchParams.get('searchGenre'), '1')
  assert.equal(new URL(filteredList.url, 'http://fixture').searchParams.get('page'), '1')
  assert.equal(new URL(filteredList.url, 'http://fixture').searchParams.get('pageSize'), '21')
  assert.equal(requests.slice(namedGenreStart).filter(req => req.url.includes('/comics/init?')).length, 1, 'genre labels and name-to-ID lookup share one initialization')
  const genresHtml = await (await fetch(`${base}/genres`)).text()
  assert.match(genresHtml, /data-testid="infinite-loader"/, 'genres renders the scroll loading boundary')
  assert.doesNotMatch(genresHtml, /aria-label="Pages"/, 'genres must not render page navigation buttons')
  assert.match(genresHtml, /Romance/, 'category labels come from data.genre in initialization')
  assert.equal(requests.slice(catalogPagesStart).filter(req => req.url.includes('/comics/genre?')).length, 0, 'catalog pages never request the separate genre endpoint')

  mode = 'home-layouts'
  const configuredHome = await fetch(`${base}/`)
  const html = await configuredHome.text()
  assert.ok(!html.includes(encryptionKey) && !html.includes(encryptionIv), 'server decryption secrets must not appear in homepage HTML or hydration state')
  assert.equal(configuredHome.status, 200)
  assert.deepEqual([...html.matchAll(/data-home-tab="([^"]+)"/g)].map(match => match[1]), ['10', '3', '4'])
  assert.equal([...html.matchAll(/<button[^>]*data-home-tab=/g)].length, 3, 'home tabs switch local state using buttons')
  assert.doesNotMatch(html, /href="\/\?tab=/, 'home tabs must not generate query-string navigation')
  const homeMarkup = html.match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.doesNotMatch(homeMarkup, /role="switch"/)
  for (const [query, cookie, enabled] of [
    ['channelId=abc', '', true],
    ['channelId=abc&comics=0', 'mando-nsfw=true', false],
    ['channelId=abc', 'mando-channel=abc; mando-nsfw=false', false],
    ['channelId=abc', 'mando-channel=original; mando-nsfw=false', false],
    ['channelId=abc&comics=1', 'mando-channel=abc; mando-nsfw=false', true],
  ] as const) {
    const start = requests.length
    const response = await fetch(`${base}/?${query}`, { headers: { Cookie: cookie } })
    if (cookie.includes('mando-channel=original'))
      assert.doesNotMatch(response.headers.get('set-cookie') || '', /mando-channel=abc/)
    assert.match(await response.text(), new RegExp(`role="switch"[^>]*aria-checked="${enabled}"`))
    const catalog = requests.slice(start).filter(req => req.url.includes('/api/comics/'))
    assert.ok(catalog.length > 0)
    for (const req of catalog) {
      assert.equal(req.headers['r-18'], enabled ? '1' : '0')
      assert.equal(new URL(req.url, base).searchParams.get('channelId'), 'abc')
    }
  }
  assert.doesNotMatch(homeMarkup, /Manhwa Only Comic/, 'inactive groups must not be mixed into the first tab')
  const manhwaMarkup = (await (await fetch(`${base}/?tab=3`, { headers: { Cookie: 'mando-nsfw=true', Referer: base } })).text()).match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.match(manhwaMarkup, /role="switch"[^>]*aria-checked="true"/)
  assert.equal(requests.findLast(req => req.url.includes('/api/comics/init?'))!.headers['r-18'], '1')
  assert.match(manhwaMarkup, /Manhwa Only Comic/)
  assert.doesNotMatch(manhwaMarkup, /Layout Comic|Actual Rank Comic/)
  assert.deepEqual([...manhwaMarkup.matchAll(/data-home-module="([^"]+)"/g)].map(match => match[1]), ['3-30'])
  const emptyGroupMarkup = (await (await fetch(`${base}/?tab=4`)).text()).match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.match(emptyGroupMarkup, /No comics yet/)
  assert.doesNotMatch(emptyGroupMarkup, /data-home-module=/)
  const invalidTabMarkup = (await (await fetch(`${base}/?tab=removed`)).text()).match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.match(invalidTabMarkup, /data-home-module="10-1"/)
  const initRequest = requests.findLast(req => req.url.startsWith('/comics-project/api/comics/init?'))!
  assert.equal(initRequest.method, 'GET', 'homepage initialization must use GET upstream')
  assert.equal(new URL(initRequest.url, 'http://fixture').searchParams.get('isWeb'), '1')
  assert.equal(initRequest.body, '', 'initialization parameters belong in the query')
  assert.deepEqual([...html.matchAll(/data-home-layout="([^"]+)"/g)].map(match => match[1]), ['hero', 'grid', 'rail', 'ranked', 'weekly', 'list', 'wide', 'rail'])
  assert.match(html, /aria-label="Featured 4"/, 'carousel must use all four comics from its own module')
  assert.match(html, /home-module-description/)
  assert.match(html, /home-wide-rail/)
  assert.match(homeMarkup, /href="\/more\/10-2"/, 'each See all link targets its own module')
  assert.doesNotMatch(homeMarkup, /href="\/more\/10-3"/, 'more=0 hides See all')
  assert.doesNotMatch(homeMarkup, /href="\/more\/10-5"/, 'missing more does not implicitly enable See all')
  assert.match(homeMarkup, /data-home-module="10-3"/, 'a disabled more link does not hide module content')
  assert.match(html, /Actual Rank Comic/)
  assert.doesNotMatch(html, /Wrong init rank content/, 'discard unused initialization cards from both rendered rankings and hydration state')
  assert.equal([...html.matchAll(/data-home-source="rank"/g)].length, 1, 'ranking appears only in its configured module')
  assert.equal([...html.matchAll(/data-home-source="week"/g)].length, 1, 'weekly data appears only in its configured module')
  assert.deepEqual([...html.matchAll(/data-week-day="(\d)"/g)].map(match => match[1]), ['1', '2', '3', '4', '5', '6', '7'])
  assert.ok(!requests.some(req => req.url.includes('/api/comics/week?')), 'slow weekly API loads on the client without blocking homepage SSR')
  const weeklyResponse = await call('/api/comics/week')
  assert.deepEqual((await weeklyResponse.json()).data, { monday: [{ id: 101, title: 'Monday Comic' }], tuesday: [{ id: 201, title: 'Tuesday Comic' }], wednesday: [], thursday: [], friday: [], saturday: [], sunday: [{ id: 701, title: 'Sunday Comic' }] }, 'one response supplies all weekday panels, including empty days')
  assert.equal(new URL(requests.at(-1)!.url, 'http://fixture').searchParams.has('week'), false, 'omitting week uses the documented all-week default')

  const moreStart = requests.length
  const moreResponse = await fetch(`${base}/more/10-2`)
  assert.equal(moreResponse.status, 200)
  const moreHtml = (await moreResponse.text()).match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.match(moreHtml, /No comics yet/, 'direct links without passed data do not fetch replacement content')
  assert.doesNotMatch(moreHtml, /Layout Comic|Manhwa Only Comic|Actual Rank Comic/)
  const rankMore = (await (await fetch(`${base}/more/10-4`)).text()).match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.match(rankMore, /No comics yet/)
  assert.doesNotMatch(rankMore, /Wrong init rank content|Layout Comic/)
  const missingMore = (await (await fetch(`${base}/more/missing`)).text()).match(/<main\b[\s\S]*?<\/main>/)![0]
  assert.match(missingMore, /No comics yet/)
  assert.doesNotMatch(missingMore, /data-home-collection=/)
  assert.equal(requests.length, moreStart, 'more pages never request init, catalog, rank or week data')

  const detailStart = requests.length
  const detailResponse = await fetch(`${base}/comic/1`)
  assert.equal(detailResponse.status, 200)
  const detailHtml = await detailResponse.text()
  assert.match(detailHtml, /Layout Comic 1/, 'a direct detail link renders full data without navigation state')
  assert.match(detailHtml, /href="\/read\/1\/1"/, 'reading becomes available from the loaded chapter list')
  assert.equal(requests.slice(detailStart).filter(req => req.url.includes('/comics/details?')).length, 1)
  const uuid = requests.slice(detailStart).find(req => req.url.includes('/comics/details?'))!.headers['x-uuid']
  assert.equal(typeof uuid, 'string')
  const visitorCookie = detailResponse.headers.getSetCookie().find(cookie => cookie.startsWith('comic_guest_uuid='))?.split(';')[0]
  assert.equal(visitorCookie, `comic_guest_uuid=${uuid}`)
  assert.ok(!requests.slice(detailStart).some(req => req.url.includes('/comics/similar?')), 'recommendations prefetch on the client without blocking server-rendered details')
  const readerStart = requests.length
  const readerResponse = await fetch(`${base}/comics/1/11?channelId=reader&comics=1&readType=1&scrollTop=24`, { headers: { Cookie: visitorCookie! } })
  assert.equal(readerResponse.status, 200)
  assert.equal(new URL(readerResponse.url).pathname, '/read/1/1')
  assert.equal(new URL(readerResponse.url).searchParams.get('scrollTop'), '24')
  for (const req of requests.slice(readerStart).filter(req => req.url.includes('/api/comics/'))) {
    assert.equal(req.headers['r-18'], '1')
    assert.equal(new URL(req.url, base).searchParams.get('channelId'), 'reader')
  }
  assert.match(await readerResponse.text(), /first.webp/)
  const chapterRequest = requests.findLast(req => req.url.includes('/chapter/details?'))!
  assert.equal(chapterRequest.headers['x-uuid'], uuid)
  assert.equal(new URL(chapterRequest.url, 'http://fixture').searchParams.get('chapterId'), '11')

  mode = 'home-rank-error'
  const partialHome = await (await fetch(`${base}/`)).text()
  assert.match(partialHome, /Layout Comic 1/, 'a failed ranking does not hide initialized modules')
  assert.match(partialHome, /data-home-source="rank"/)
  assert.match(partialHome, /Try again/, 'ranking can retry in its configured position')
  assert.match(partialHome, /data-home-source="week"/, 'weekly module is independent of ranking failure')
  assert.deepEqual(contractErrors, [], 'all rendered pages and actions must use the new DTO field names')
})
