// Run after npm run build. Every upstream request goes to this loopback fixture.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

test('production proxy preserves the API contract and isolates user sessions', { timeout: 30000 }, async (t) => {
  const requests: Array<{ url: string, method: string, headers: IncomingHttpHeaders, body: string }> = []
  const contractErrors: string[] = []
  let mode = 'success'
  let catalogGate: Promise<void> | undefined
  const fixture = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push({ url: req.url || '/', method: req.method || '', headers: req.headers, body })
    const requestUrl = new URL(req.url || '/', 'http://fixture')
    const json = body ? JSON.parse(body) : {}
    const legacyFields = ['account_id', 'comics_id', 'chapter_id', 'chapter_ids', 'page_size', 'search_title', 'search_genre', 'search_state', 'comics_name', 'verify_email', 'order_id']
    for (const field of legacyFields) {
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
            { id: 2, style: 2, title: 'Grid', comics },
            { id: 1, style: '1', title: '', comics },
            { id: 3, style: 1, title: 'Rail', comics },
            { id: 4, style: 3, title: 'Ranked', comics: [{ id: 999, title: 'Wrong init rank content' }] },
            { id: 8, style: 6, title: 'Daily updates', comics: [] },
            { id: 5, style: 4, title: 'List', comics },
            { id: 6, style: 5, title: 'Wide', comics },
            { id: 7, style: 999, title: 'Unknown style', comics },
          ] }] }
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
      if (path.endsWith('/init')) res.end(JSON.stringify({ code: 500, message: 'init unavailable' }))
      else {
        const comic = { id: 1, title: 'Fixture Comic', genres: [] }
        const data = path.endsWith('/genre')
          ? [{ id: 1, genre: 'Romance' }]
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
    if (mode === 'expired') {
      res.end(JSON.stringify({ code: -401, message: 'Expired' }))
      return
    }
    if (mode === 'sql-error') {
      res.end(JSON.stringify({ code: 500, msg: 'SQL secret details' }))
      return
    }
    const info = { id: 91, nickname: 'Test Reader', accountId: 'fixture@example.test', verifyEmail: 'verified@example.test', balance: 200, memberDate: '2026-12-31' }
    const data = requestUrl.pathname.endsWith('/user/register')
      ? { authorization: 'test-raw-token', info }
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
  const child = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: process.cwd(), windowsHide: true,
    env: { ...process.env, NITRO_HOST: '127.0.0.1', NITRO_PORT: String(port), NUXT_BACKEND_BASE: `http://127.0.0.1:${(fixture.address() as AddressInfo).port}/comics-project`, NUXT_PACKAGE_NAME: 'test.product', NUXT_CHANNEL_ID: 'test-channel', NUXT_PUBLIC_USE_MOCK: 'false' },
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
  const call = (path: string, options?: RequestInit) => fetch(`${base}/api/backend${path}`, options)
  const login = await call('/api/user/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify({ type: 'email', accountId: 'fixture@example.test', password: 'fixture-only' }) })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie')!
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /SameSite=Lax/i)
  const auth = cookie.split(';')[0]!
  const loginData = (await login.json()).data
  assert.equal(loginData.authorization, undefined, 'raw token must only be stored in the HttpOnly cookie')
  assert.equal(loginData.info.memberDate, '2026-12-31')
  assert.equal(loginData.info.verifyEmail, 'verified@example.test')
  assert.equal(requests.at(-1)!.headers['x-package-name'], 'test.product')
  assert.equal(requests.at(-1).headers.device, 'web')
  assert.equal(requests.at(-1).headers['r-18'], '0')
  assert.equal(requests.at(-1).headers['x-channel-id'], 'test-channel')
  assert.ok(!requests.at(-1).url.includes('/comics-planet'))

  const quoted = await call('/api/comics/chapter/calculate?comicsId=10&chapterIds=201&chapterIds=209&comics_language=pt', { headers: { Cookie: auth } })
  assert.equal(quoted.status, 200)
  assert.equal(requests.at(-1).headers.authorization, 'test-raw-token')
  const url = new URL(requests.at(-1).url, 'http://fixture')
  assert.deepEqual(url.searchParams.getAll('chapterIds'), ['201', '209'])
  assert.equal(url.searchParams.get('comics_language'), 'pt')
  assert.equal((await quoted.json()).data.consume_icon_amount, 30, 'response VO keeps its documented snake_case fields')
  assert.match(quoted.headers.get('cache-control')!, /no-store/)

  await call('/api/comics/collect/save?channelId=wrong-channel&device=apple&comics_language=ja&comicsLanguage=de&r18=1', { method: 'POST', headers: { 'Cookie': auth, 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify({ comicsId: 6376, channelId: 'wrong-channel', channel_id: 'wrong-channel', device: 'apple', comics_language: 'fr', comicsLanguage: 'de', r18: 1 }) })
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
  for (const [path, body] of [
    ['/api/comics/collect/del', { comicsId: [6376, 6377] }],
    ['/api/comics/chapter/buy', { chapterId: 236974 }],
    ['/api/comics/comment/save', { comicsId: 6376, score: 4 }],
    ['/api/user/bindEmail', { verifyEmail: 'fixture@example.test', code: '123456' }],
    ['/payment/subscription/cancel', { orderId: 'fixture-order' }],
  ] as const) {
    const result = await call(path, { method: 'POST', headers: { 'Cookie': auth, 'Content-Type': 'application/json', 'Origin': base }, body: JSON.stringify(body) })
    assert.equal(result.status, 200)
    assert.deepEqual(JSON.parse(requests.at(-1).body), body)
  }
  const before = requests.length
  assert.equal((await call('/api/comics/collect/save', { method: 'POST', headers: { Origin: 'https://foreign.example' } })).status, 403)
  assert.equal((await call('/api/user/logout', { method: 'POST' })).status, 404)
  assert.equal((await call('/internal/v1/auth/resolve')).status, 404)
  assert.equal((await call('/api/comics/genre', { method: 'POST' })).status, 404)
  assert.equal((await call('/api/comics/init', { method: 'POST' })).status, 404)
  assert.equal(requests.length, before)

  const signedOut = await fetch(`${base}/api/session`, { method: 'DELETE', headers: { Cookie: auth, Origin: base } })
  assert.equal((await signedOut.json()).authenticated, false)
  assert.match(signedOut.headers.get('set-cookie')!, /Max-Age=0/i)
  assert.equal(requests.length, before, 'ordinary sign-out must never call account deletion')

  mode = 'expired'
  const expired = await call('/api/user/info', { headers: { Cookie: auth } })
  assert.equal((await expired.json()).code, -401)
  assert.match(expired.headers.get('set-cookie')!, /Max-Age=0/i)
  mode = 'sql-error'
  assert.doesNotMatch(await (await call('/api/comics/genre')).text(), /SQL secret/)
  mode = 'html'
  assert.equal((await call('/api/comics/genre')).status, 502)
  mode = 'http-error'
  const failuresBefore = requests.length
  assert.equal((await call('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 502)
  assert.equal(requests.length - failuresBefore, 1, 'writes must never retry automatically')

  // Hold all upstream responses. Each independent request must start before
  // any response is released, so serial SSR waterfalls cannot pass this check.
  mode = 'render'
  for (const [page, expected] of [
    ['/', ['/api/comics/init', '/api/comics/list', '/api/comics/rank']],
    ['/genres', ['/api/comics/genre', '/api/comics/list']],
  ] as const) {
    let release!: () => void
    catalogGate = new Promise<void>((resolve) => {
      release = resolve
    })
    const start = requests.length
    const rendered = fetch(`${base}${page}`)
    try {
      for (let attempt = 0; attempt < 200; attempt++) {
        if (expected.every(path => requests.slice(start).some(req => req.url.startsWith(`/comics-project${path}?`)))) break
        await delay(10)
      }
      for (const path of expected) assert.ok(requests.slice(start).some(req => req.url.startsWith(`/comics-project${path}?`)), `${page}: ${path} must start without waiting for other data`)
    }
    finally { release() }
    const response = await rendered
    assert.equal(response.status, 200)
    assert.match(await response.text(), /Fixture Comic/)
    assert.equal(requests.slice(start).filter(req => req.url.startsWith('/comics-project/api/comics/list?')).length, 1, 'resolving genre labels must not restart the same list')
  }
  const namedGenre = await fetch(`${base}/genres?genre=Romance`)
  assert.match(await namedGenre.text(), /Fixture Comic/)
  const filteredList = requests.findLast(req => req.url.startsWith('/comics-project/api/comics/list?'))!
  assert.equal(new URL(filteredList.url, 'http://fixture').searchParams.get('searchGenre'), '1')
  assert.equal(new URL(filteredList.url, 'http://fixture').searchParams.get('page'), '1')
  assert.equal(new URL(filteredList.url, 'http://fixture').searchParams.get('pageSize'), '21')
  const genresHtml = await (await fetch(`${base}/genres`)).text()
  assert.match(genresHtml, /data-testid="infinite-loader"/, 'genres renders the scroll loading boundary')
  assert.doesNotMatch(genresHtml, /aria-label="Pages"/, 'genres must not render page navigation buttons')

  mode = 'home-layouts'
  const configuredHome = await fetch(`${base}/`)
  const html = await configuredHome.text()
  assert.equal(configuredHome.status, 200)
  const initRequest = requests.findLast(req => req.url.startsWith('/comics-project/api/comics/init?'))!
  assert.equal(initRequest.method, 'GET', 'homepage initialization must use GET upstream')
  assert.equal(new URL(initRequest.url, 'http://fixture').searchParams.get('isWeb'), '1')
  assert.equal(initRequest.body, '', 'initialization parameters belong in the query')
  assert.deepEqual([...html.matchAll(/data-home-layout="([^"]+)"/g)].map(match => match[1]), ['hero', 'grid', 'rail', 'ranked', 'weekly', 'list', 'wide', 'rail'])
  assert.match(html, /aria-label="Featured 4"/, 'carousel must use all four comics from its own module')
  assert.match(html, /home-module-description/)
  assert.match(html, /home-wide-rail/)
  assert.match(html, /Actual Rank Comic/)
  assert.doesNotMatch(html, /Wrong init rank content/)
  assert.equal([...html.matchAll(/data-home-source="rank"/g)].length, 1, 'ranking appears only in its configured module')
  assert.equal([...html.matchAll(/data-home-source="week"/g)].length, 1, 'weekly data appears only in its configured module')
  assert.deepEqual([...html.matchAll(/data-week-day="(\d)"/g)].map(match => match[1]), ['1', '2', '3', '4', '5', '6', '7'])
  assert.ok(!requests.some(req => req.url.includes('/api/comics/week?')), 'slow weekly API loads on the client without blocking homepage SSR')
  const weeklyResponse = await call('/api/comics/week')
  assert.deepEqual((await weeklyResponse.json()).data, { monday: [{ id: 101, title: 'Monday Comic' }], tuesday: [{ id: 201, title: 'Tuesday Comic' }], wednesday: [], thursday: [], friday: [], saturday: [], sunday: [{ id: 701, title: 'Sunday Comic' }] }, 'one response supplies all weekday panels, including empty days')
  assert.equal(new URL(requests.at(-1)!.url, 'http://fixture').searchParams.has('week'), false, 'omitting week uses the documented all-week default')

  const detailStart = requests.length
  const detailResponse = await fetch(`${base}/comic/1`)
  assert.equal(detailResponse.status, 200)
  const detailHtml = await detailResponse.text()
  assert.match(detailHtml, /Layout Comic 1/, 'a direct detail link renders full data without navigation state')
  assert.match(detailHtml, /href="\/read\/1\/1"/, 'reading becomes available from the loaded chapter list')
  assert.equal(requests.slice(detailStart).filter(req => req.url.includes('/comics/details?')).length, 1)
  assert.ok(!requests.slice(detailStart).some(req => req.url.includes('/comics/similar?')), 'recommendations prefetch on the client without blocking server-rendered details')
  const readerResponse = await fetch(`${base}/read/1/1`)
  assert.equal(readerResponse.status, 200)
  assert.match(await readerResponse.text(), /first.webp/)
  const chapterRequest = requests.findLast(req => req.url.includes('/chapter/details?'))!
  assert.equal(new URL(chapterRequest.url, 'http://fixture').searchParams.get('chapterId'), '11')

  mode = 'home-rank-error'
  const partialHome = await (await fetch(`${base}/`)).text()
  assert.match(partialHome, /Layout Comic 1/, 'a failed ranking does not hide initialized modules')
  assert.match(partialHome, /data-home-source="rank"/)
  assert.match(partialHome, /Try again/, 'ranking can retry in its configured position')
  assert.match(partialHome, /data-home-source="week"/, 'weekly module is independent of ranking failure')
  assert.deepEqual(contractErrors, [], 'all rendered pages and actions must use the new DTO field names')
})
