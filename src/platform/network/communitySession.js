import { isNativePlatform } from '../runtime'

// Each transport has one owner. Same-origin web sessions never expose tokens to JS.
// A cross-origin browser preview has only a tab lifetime. Android persists by service.
export function communitySession(origin) {
  const native = isNativePlatform()
  const browser = !native && (!origin || origin === location.origin)
  const key = 'pinix.session:' + (origin || location.origin)
  let cached
  async function read() {
    if (browser || (native && !origin)) return null
    if (!native) return sessionStorage.getItem(key)
    if (cached === undefined) {
      const { SecureStorage } = await import('@aparajita/capacitor-secure-storage')
      cached = await SecureStorage.getItem(key)
    }
    return cached
  }
  async function save(token) {
    if (browser || (native && !origin)) return
    if (native) {
      const { SecureStorage } = await import('@aparajita/capacitor-secure-storage')
      if (token) await SecureStorage.setItem(key, token)
      else await SecureStorage.removeItem(key)
      cached = token || null
    } else if (token) sessionStorage.setItem(key, token)
    else sessionStorage.removeItem(key)
  }
  return { read, save, browser }
}
