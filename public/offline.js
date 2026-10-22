const offlineCopy = {
  'en': ['You’re offline', 'A little pause in the story.', 'Reconnect to the internet to get back to your next chapter.', 'Try again', 'Your reading progress stays on this device.'],
  'de': ['Du bist offline', 'Eine kleine Lesepause.', 'Verbinde dich mit dem Internet, um dein nächstes Kapitel zu lesen.', 'Erneut versuchen', 'Dein Lesefortschritt bleibt auf diesem Gerät.'],
  'es': ['Sin conexión', 'Una pequeña pausa en la historia.', 'Conéctate a internet para volver a tu próximo capítulo.', 'Reintentar', 'Tu progreso de lectura permanece en este dispositivo.'],
  'ja': ['オフラインです', '物語を、少しひと休み。', 'インターネットに接続して、次の章へ進みましょう。', '再試行', '読書の進み具合はこの端末に保存されています。'],
  'pt-BR': ['Você está offline', 'Uma pequena pausa na história.', 'Conecte-se à internet para voltar ao próximo capítulo.', 'Tentar novamente', 'Seu progresso de leitura fica neste dispositivo.'],
  'fr': ['Vous êtes hors ligne', 'Une petite pause dans l’histoire.', 'Reconnectez-vous à internet pour retrouver votre prochain chapitre.', 'Réessayer', 'Votre progression de lecture reste sur cet appareil.'],
}
let savedLocale
try { savedLocale = decodeURIComponent(document.cookie.match(/(?:^|;\s*)mando-language=([^;]*)/)?.[1] || '') }
catch { /* Use the browser language when a cookie is malformed. */ }
const browserLocale = navigator.language.startsWith('pt') ? 'pt-BR' : navigator.language.split('-')[0]
const locale = Object.hasOwn(offlineCopy, savedLocale) ? savedLocale : Object.hasOwn(offlineCopy, browserLocale) ? browserLocale : 'en'
const copy = offlineCopy[locale]
document.documentElement.lang = locale
const appearance = document.cookie.match(/(?:^|;\s*)mando-appearance=([^;]*)/)?.[1]
const light = appearance === 'light' || (appearance === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)
document.documentElement.dataset.theme = light ? 'light' : 'dark'
document.title = `${copy[0]} · MANDO`
for (const [index, key] of ['label', 'title', 'description', 'retry', 'saved'].entries()) {
  document.querySelector(`[data-copy="${key}"]`).textContent = copy[index]
}
function reconnect() {
  if (location.pathname === '/offline.html') location.replace('/')
  else location.reload()
}
document.getElementById('retry').addEventListener('click', reconnect)
window.addEventListener('online', reconnect)
