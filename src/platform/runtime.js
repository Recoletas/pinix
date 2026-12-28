import { Capacitor } from '@capacitor/core'

// Production builds the browser PWA. Capacitor uses the mobile and ime-probe modes.
const web = import.meta.env?.MODE === 'production'
export const native = !web && Capacitor.isNativePlatform()

export function isNativePlatform() {
  return native
}

// Keep native key storage out of both web credential paths and the PWA cache.
export const deviceSecrets = native
  ? async () => (await import('@aparajita/capacitor-secure-storage')).SecureStorage
  : null

export function currentPlatform() {
  return web ? 'web' : Capacitor.getPlatform()
}
