import { shallowRef, watchEffect } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'

// Android resizes the WebView. Mobile browsers can instead pan a shorter visual viewport.
export function usePageViewport(active = () => true) {
  const style = shallowRef()
  watchEffect((clean) => {
    const screen = window.visualViewport
    if (!screen || !active()) return
    function resize() {
      if (screen.scale === 1) style.value = { height: screen.height + 'px', top: screen.offsetTop + 'px' }
    }
    resize()
    screen.addEventListener('resize', resize)
    screen.addEventListener('scroll', resize)
    clean(() => {
      style.value = undefined
      screen.removeEventListener('resize', resize)
      screen.removeEventListener('scroll', resize)
    })
  })
  return style
}

// Register before the editor's leave guard. Browser Back, like Android Back, should
// first dismiss the active tool. "Save as note" and other in-app links still navigate.
export function useAssistantBack(active = () => true) {
  const history = useRouter().options.history
  function back(to, from) {
    if (!active() || history.location !== to.fullPath || history.state.forward !== from.fullPath) return
    const event = new CustomEvent('pinax:mobile-back', { cancelable: true })
    if (!window.dispatchEvent(event)) return false
  }
  onBeforeRouteLeave(back)
  onBeforeRouteUpdate(back)
}
