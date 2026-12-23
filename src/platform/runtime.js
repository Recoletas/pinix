import { Capacitor } from '@capacitor/core'

// Production builds the browser PWA. Capacitor uses the mobile and ime-probe modes.
const web = import.meta.env?.MODE === 'production'

export function isNativePlatform() {
  return !web && Capacitor.isNativePlatform()
}

export function currentPlatform() {
  return web ? 'web' : Capacitor.getPlatform()
}
