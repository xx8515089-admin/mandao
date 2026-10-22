export function usePwa() {
  const app = useNuxtApp()
  return {
    canInstall: useState('pwa-can-install', () => false),
    iosInstall: useState('pwa-ios-install', () => false),
    installing: useState('pwa-installing', () => false),
    updateAvailable: useState('pwa-update-available', () => false),
    updating: useState('pwa-updating', () => false),
    install: () => app.$pwa?.install(),
    update: () => app.$pwa?.update(),
  }
}
