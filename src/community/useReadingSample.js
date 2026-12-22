import { watch, onScopeDispose } from 'vue'
import { myPreferences, temporary, me, preview } from './state'

// Count completed reading sessions only. No text, offsets or scroll history leave the device.
export function useReadingSample(row, panel, anchor) {
  const allowed = () =>
    row.value &&
    me.value &&
    !temporary.value &&
    !preview.value &&
    !myPreferences.value.paused &&
    myPreferences.value.shareReading
  let entered,
    elapsed = 0,
    peak = 0,
    backtracks = 0,
    discussions = 0
  function recordScroll() {
    if (panel.value) return
    peak = Math.max(peak, scrollY)
    if (peak - scrollY >= innerHeight * 0.6) {
      backtracks++
      peak = scrollY
    }
  }
  function visibility() {
    if (document.hidden) {
      if (entered != null) elapsed += performance.now() - entered
      entered = null
    } else if (entered == null) entered = performance.now()
  }
  function detach() {
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('scroll', recordScroll)
    elapsed = peak = backtracks = discussions = 0
    entered = null
  }
  watch([allowed, () => me.value?.id], () => {
    detach()
    if (!allowed()) return
    visibility()
    window.addEventListener('scroll', recordScroll, { passive: true })
    document.addEventListener('visibilitychange', visibility)
  })
  watch(panel, (name) => {
    if (allowed() && name === 'comments' && anchor.value != null) discussions++
  })
  onScopeDispose(detach)
  return () => {
    if (!allowed()) return
    const foreground = Math.round((elapsed + (entered == null ? 0 : performance.now() - entered)) / 1000)
    return { foreground, backtracks, discussions }
  }
}
