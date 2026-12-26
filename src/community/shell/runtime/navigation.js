import { reactive, shallowRef } from 'vue'
import { showToast } from 'vant'

export const ui = reactive({
  ready: false,
  problem: '',
  selected: null,
  panel: '',
  pendingWrite: null,
  authMode: 'login',
})
export const newDraft = shallowRef(null)
export let router
export function bindRouter(r) {
  router = r
}
export function back(fallback = '/') {
  if (history.state?.back) router.back()
  else router.replace(fallback)
}
export function notice(message) {
  showToast({ message, position: 'bottom', duration: 2200 })
}
export function menu(item, panel = 'item') {
  ui.selected = item
  ui.panel = panel
}
