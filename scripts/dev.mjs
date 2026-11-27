import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

// Nuxt otherwise silently picks another HTTP port while HMR stays on 24678.
// A second instance in the same workspace can also overwrite generated modules.
async function assertAvailable(port) {
  const probe = createServer()
  await new Promise((resolve, reject) => {
    probe.once('error', reject)
    probe.listen({ port, host: '0.0.0.0', exclusive: true }, () => probe.close(resolve))
  })
}

try {
  await assertAvailable(3000)
  await assertAvailable(24678)
  const cli = fileURLToPath(new URL('../node_modules/nuxt/bin/nuxt.mjs', import.meta.url))
  const child = spawn(process.execPath, [cli, 'dev', '--host', '0.0.0.0', '--port', '3000', ...process.argv.slice(2)], {
    stdio: 'inherit', windowsHide: true,
  })
  child.once('error', (error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  child.once('exit', (code) => {
    process.exitCode = code ?? 1
  })
}
catch (error) {
  console.error('Dev server ports 3000 or 24678 are already in use or unavailable. Keep one dev server running; open http://localhost:3000 or stop the previous server before restarting.')
  console.error(error.message)
  process.exitCode = 1
}
