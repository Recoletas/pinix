// This module replaces the shell entry only in `npm run demo`.
// Choose the session before Vue reads its initial scope. Normal builds never import this bridge.
const params = new URLSearchParams(location.search)
const connected = !!import.meta.env.VITE_PINAX_API_ORIGIN && params.get('session') === 'community'
if (connected) sessionStorage.removeItem('pinix.offline')
else sessionStorage.setItem('pinix.offline', '1')

const ready = import('../src/community/shell/main.js')
if (window !== window.parent && params.has('tour')) {
  window.pinixTour = ready.then(() => import('./phone.js')).then((phone) => phone.connect(connected))
}
