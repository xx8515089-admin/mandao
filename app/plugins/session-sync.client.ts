import { SESSION_SIGNAL_KEY } from '~/utils/sessionSignal'

export default defineNuxtPlugin((nuxt) => {
  const binding = useSessionBinding()
  const { init } = useAccount()
  binding.checkSignal()
  nuxt.hook('app:mounted', binding.syncProfile)
  let restoring = false
  async function restore() {
    if (restoring) return
    restoring = true
    try {
      let version: number
      do {
        version = binding.syncRequested.value
        await nuxt.runWithContext(() => init())
      } while (version !== binding.syncRequested.value)
    }
    finally { restoring = false }
  }
  const stop = watch(binding.syncRequested, () => {
    void restore()
  })
  function storage(event: StorageEvent) {
    if (event.key === SESSION_SIGNAL_KEY || event.key === null) binding.checkSignal()
  }
  function resume() {
    if (document.visibilityState === 'visible') binding.checkSignal()
  }
  window.addEventListener('storage', storage)
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', resume)
  nuxt.vueApp.onUnmount(() => {
    stop()
    window.removeEventListener('storage', storage)
    window.removeEventListener('focus', resume)
    document.removeEventListener('visibilitychange', resume)
  })
})
