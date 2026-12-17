interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default defineNuxtPlugin((nuxtApp) => {
  const canInstall = useState('pwa-can-install', () => false)
  const installGuide = useState('pwa-install-guide', () => '')
  const installing = useState('pwa-installing', () => false)
  const updateAvailable = useState('pwa-update-available', () => false)
  const updating = useState('pwa-updating', () => false)
  let prompt: InstallPromptEvent | undefined
  let installed = false
  let registration: ServiceWorkerRegistration | undefined
  let reloadRequested = false
  let reloaded = false

  async function install() {
    if (!prompt || installing.value) return
    const current = prompt
    prompt = undefined
    canInstall.value = false
    installing.value = true
    try {
      await current.prompt()
      await current.userChoice
    }
    catch { /* The browser may revoke or dismiss the one-use prompt. */ }
    finally { installing.value = false }
  }

  function update() {
    if (!registration?.waiting || updating.value) return
    reloadRequested = true
    updating.value = true
    registration.waiting.postMessage({ type: 'SKIP_WAITING' })
  }

  const provide = { pwa: { install, update } }
  if (import.meta.dev || !window.isSecureContext || !('serviceWorker' in navigator)) return { provide }

  const standalone = window.matchMedia('(display-mode: standalone)')
  const isStandalone = () => standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  const agent = navigator.userAgent
  const isIOS = /iPad|iPhone|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isChrome = /Chrome\//.test(agent) && !/Edg|OPR\/|; wv/.test(agent)
  let guide = ''
  if (isIOS) guide = 'Open the Share menu, then tap Add to Home Screen.'
  else if (isChrome && /Android/.test(agent)) guide = 'In Chrome, open the menu and choose Install and create shortcut → Install.'
  else if (isChrome) guide = 'In Chrome, open the menu and choose Cast, save, and share → Install page as app.'

  const syncInstall = () => {
    const showInstall = !installed && !isStandalone()
    installGuide.value = showInstall ? guide : ''
    canInstall.value = showInstall && Boolean(prompt)
  }
  syncInstall()
  standalone.addEventListener('change', syncInstall)
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event as InstallPromptEvent
    syncInstall()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    prompt = undefined
    syncInstall()
  })
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    updateAvailable.value = false
    // First install and updates in another tab must not interrupt reading/forms.
    if (reloadRequested && !reloaded) {
      reloaded = true
      window.location.reload()
    }
  })

  async function register() {
    try {
      registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      const syncUpdate = () => {
        updateAvailable.value = Boolean(registration?.waiting && navigator.serviceWorker.controller)
      }
      syncUpdate()
      const watchInstalling = () => {
        registration?.installing?.addEventListener('statechange', syncUpdate)
      }
      watchInstalling()
      registration.addEventListener('updatefound', watchInstalling)
      let lastCheck = Date.now()
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 60 * 60 * 1000) return
        lastCheck = Date.now()
        void registration?.update().catch(() => {})
      })
    }
    catch (error) { console.warn('[ManDao] PWA registration unavailable', error) }
  }
  nuxtApp.hook('app:mounted', () => {
    if (document.readyState === 'complete') void register()
    else {
      window.addEventListener('load', () => {
        void register()
      }, { once: true })
    }
  })
  return { provide }
})
