import { computed, ref, watch, onScopeDispose } from 'vue'
import { myPreferences, temporary, me, preview, card, reacted } from '../shell/runtime/scope'
import { observing, observe, opened } from './public/readingStudy'

// Count completed reading sessions only. No text, offsets or scroll history leave the device.
export function useReadingSample(row, panel, anchor) {
  const branches = ref()
  const viaFollow = ref(!!history.state?.viaFollow)
  const viaBranch = !!history.state?.storySource
  const askOpinion = computed(() => observing.value && viaFollow.value)
  function rate(liked) {
    observe({ rated: 1, liked })
    viaFollow.value = false
  }
  watch(
    () => row.value?.version,
    () => {
      if (!observing.value || !row.value) return
      const { id, chapter } = row.value
      const chapters = card(id)?.chapters || []
      const index = chapters.findIndex((c) => c.id === chapter)
      const read = chapters[index]?.read
      opened({
        lead: !!history.state?.issueLead,
        branch: viaBranch,
        saved: reacted('save', id) && !!read,
        updated: !read && index > 0 && chapters.slice(0, index).some((c) => c.read),
      })
    },
  )
  const maySend = () =>
    row.value &&
    me.value &&
    !temporary.value &&
    !preview.value &&
    !myPreferences.value.paused &&
    myPreferences.value.shareReading
  const allowed = () => row.value && (observing.value || maySend())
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
  function seconds() {
    return Math.round((elapsed + (entered == null ? 0 : performance.now() - entered)) / 1000)
  }
  function sample() {
    if (maySend()) return { foreground: seconds(), backtracks, discussions }
  }
  function reachedEnd() {
    if (!observing.value) return
    const foreground = seconds()
    observe({
      ends: 1,
      seconds: foreground,
      offers: !!branches.value?.siblings.length,
      continued: viaBranch,
      continuedSeconds: viaBranch ? foreground : 0,
    })
  }
  return { sample, reachedEnd, branches, askOpinion, rate }
}
