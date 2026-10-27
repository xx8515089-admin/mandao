import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const workspace = resolve(dirname(fileURLToPath(import.meta.url)), '..')
execFileSync(process.execPath, [join(workspace, 'node_modules/nuxt/bin/nuxt.mjs'), 'generate'], {
  cwd: workspace,
  env: { ...process.env, NUXT_STATIC_BUILD: 'true' },
  stdio: 'inherit',
})

const output = join(workspace, '.output/public')
assert.ok(existsSync(join(output, 'index.html')), 'Static generation did not produce index.html')
const dist = join(workspace, 'dist')
assert.equal(resolve(dist), join(workspace, 'dist'))
if (existsSync(dist)) rmSync(dist, { recursive: true, force: true })
cpSync(output, dist, {
  recursive: true,
  dereference: true,
  filter: source => !source.endsWith('.map')
    && source !== join(output, 'images/hero-knight.png'),
})
const worker = readFileSync(join(workspace, 'pwa/service-worker.js'), 'utf8')
const version = createHash('sha256').update(readFileSync(join(dist, 'index.html'))).update(worker).digest('hex').slice(0, 20)
writeFileSync(join(dist, 'sw.js'), `const BUILD_VERSION = ${JSON.stringify(version)};\n${worker}`)

// A static release must never contain private runtime configuration or a server.
const forbidden = new Set(['.env', 'ecosystem.config.cjs', 'node_modules', 'server', 'nitro.json'])
const privateEnv = existsSync(join(workspace, '.env')) ? parseEnv(readFileSync(join(workspace, '.env'), 'utf8')) : {}
const secrets = [privateEnv.NUXT_BACKEND_ENCRYPTION_KEY, privateEnv.NUXT_BACKEND_ENCRYPTION_IV].filter(Boolean)
let files = 0
function verify(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    assert.ok(!forbidden.has(entry.name), `Server-only artifact found: ${entry.name}`)
    const path = join(directory, entry.name)
    if (entry.isDirectory()) verify(path)
    else {
      assert.ok(!/\.(?:map|md)$/i.test(entry.name), `Non-static artifact found: ${entry.name}`)
      const contents = readFileSync(path)
      for (const secret of secrets) assert.ok(!contents.includes(Buffer.from(secret)), `Private runtime configuration found in ${path}`)
      files++
    }
  }
}
verify(dist)
const archive = join(workspace, 'dist.zip')
assert.equal(resolve(archive), join(workspace, 'dist.zip'))
if (existsSync(archive)) rmSync(archive)
execFileSync('tar', ['--format', 'zip', '-cf', archive, '-C', workspace, 'dist'])
const checksum = createHash('sha256').update(readFileSync(archive)).digest('hex')
writeFileSync(`${archive}.sha256`, `${checksum}  dist.zip\n`)
const releases = join(workspace, '.data/releases')
mkdirSync(releases, { recursive: true })
const result = { archive, bytes: statSync(archive).size, files, checksum, static: true, privateConfigIncluded: false }
writeFileSync(join(releases, 'latest-static-package.json'), JSON.stringify(result, null, 2) + '\n')
console.log(JSON.stringify(result))
