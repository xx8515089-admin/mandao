// App routes provide their own header and return without unloading the app.
if (window.self !== window.top && new URLSearchParams(location.search).get('embedded') === '1') {
  document.documentElement.classList.add('legal-embedded')
}
// Standalone document visits keep a working return link too.
const backLink = document.querySelector('.legal-back')
backLink?.addEventListener('click', (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  try {
    const previous = new URL(document.referrer)
    const legalPaths = ['/terms_and_Conditions.html', '/privacy_Policy.html', '/account/terms', '/account/privacy']
    if (previous.origin === location.origin && !legalPaths.includes(previous.pathname) && history.length > 1) {
      event.preventDefault()
      history.back()
    }
  }
  catch {
    // Direct visits and external referrers use the ordinary /me link.
  }
})
