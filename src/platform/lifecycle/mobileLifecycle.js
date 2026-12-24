import { ref } from 'vue'
import { App as CapacitorApp } from '@capacitor/app'
import { Keyboard } from '@capacitor/keyboard'
import { StatusBar, Style } from '@capacitor/status-bar'
import { isNativePlatform } from '../runtime.js'

export const keyboardVisible = ref(false)

export async function installMobileLifecycle(router, storageMirror) {
  if (!isNativePlatform()) return () => {}
  document.documentElement.classList.add('pinax-native')
  await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {})
  await StatusBar.setStyle({ style: Style.Default }).catch(() => {})

  const listeners = await Promise.all([
    CapacitorApp.addListener('appStateChange', async ({ isActive }) => {
      if (!isActive) window.dispatchEvent(new Event('pinix:pause'))
      if (!isActive && storageMirror) await storageMirror.flush()
    }),
    CapacitorApp.addListener('backButton', async () => {
      // Give overlay listeners on window a capture phase before page-level navigation.
      const event = new CustomEvent('pinax:mobile-back', { cancelable: true, bubbles: true })
      if (!document.dispatchEvent(event)) return
      if (storageMirror && !(await storageMirror.flush()).ok) return
      if (window.history.state?.back) router.back()
      else if (router.currentRoute.value.path !== '/') await router.replace('/')
      else await CapacitorApp.minimizeApp()
    }),
    Keyboard.addListener('keyboardWillShow', ({ keyboardHeight }) => {
      keyboardVisible.value = true
      document.documentElement.classList.add('pinax-keyboard-open')
      document.documentElement.style.setProperty('--pinax-keyboard-height', `${keyboardHeight}px`)
    }),
    Keyboard.addListener('keyboardWillHide', () => {
      keyboardVisible.value = false
      document.documentElement.classList.remove('pinax-keyboard-open')
      document.documentElement.style.removeProperty('--pinax-keyboard-height')
    })
  ])
  return () => listeners.forEach((listener) => listener.remove())
}
