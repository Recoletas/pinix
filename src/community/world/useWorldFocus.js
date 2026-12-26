import { computed, nextTick, reactive, ref } from 'vue'
import { readingScope, temporary } from '../shell/runtime/scope'
import { notice } from '../shell/runtime/navigation'
import { options, saveOptions } from '../shell/runtime/theme'

// ReadingMoments owns one memory per edition and visible chapter set. Only
// the preferred mode survives a fresh session, never an entity or a quotation.
export function useWorldFocus(props) {
  const { memory, book } = props
  const home = reactive((memory.home ??= { trail: [], ids: {} }))
  const scope = JSON.stringify([readingScope(), book.id, book.version])
  const preferred = computed(() => options.worldViews?.[scope])
  const mode = computed(() => {
    const { modes, primary } = props.plan
    if (modes.includes(home.mode)) return home.mode
    return !temporary.value && modes.includes(preferred.value) ? preferred.value : primary
  })
  const pinned = computed(() => preferred.value === mode.value)
  const graphKey = ref(0)
  const region = ref()
  const actor = () => memory.graph.actor || props.plan.actor?.id
  function remember() {
    const step = { mode: mode.value, top: window.scrollY, ids: { ...home.ids } }
    if (step.mode === '关系') {
      const { line, camera } = memory.graph
      step.graph = { actor: actor(), line, camera: { ...camera } }
    }
    home.trail.push(step)
    if (home.trail.length > 8) home.trail.shift()
  }
  function choose(view, id) {
    if (mode.value === view && !id) return
    if (mode.value !== view) remember()
    if (view === '关系' && id && id !== actor()) memory.graph.focus(id)
    if (id) home.ids[view] = id
    home.mode = view
    // Leave the page still when switching with the local toolbar.
    if (region.value.getBoundingClientRect().top < 0)
      nextTick(() => region.value?.scrollIntoView({ block: 'start' }))
  }
  function back() {
    const step = home.trail.pop()
    if (!step) return false
    home.mode = step.mode
    home.ids = step.ids
    if (step.graph) {
      Object.assign(memory.graph, step.graph)
      graphKey.value++
    }
    nextTick(() => window.scrollTo(0, step.top))
    return true
  }
  function pin() {
    options.worldViews ??= {}
    if (pinned.value) {
      delete options.worldViews[scope]
      reset()
      notice('已恢复自动选择')
    } else {
      options.worldViews[scope] = mode.value
      home.trail = []
      notice('已固定' + mode.value + '为本书首页视图')
    }
    saveOptions()
  }
  function reset() {
    home.mode = undefined
    home.trail = []
  }
  return { reset, region, home, mode, pinned, pin, graphKey, actor, remember, choose, back }
}
