import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { program } from './program'

const onlineSteps = new Set([
  'join',
  'taste',
  'intro',
  'models',
  'ask',
  'tools',
  'trial',
  'review',
  'discover',
  'read',
  'shelf',
  'type',
  'contents',
  'short',
  'fork',
  'relay',
])
const route = () => location.hash.slice(1)
const timeout = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function useTour(menu) {
  const connected = ref(false)
  const session = ref('')
  const showText = ref(true)
  const id = ref(route() || 'intro')
  const busy = ref(true)
  const message = ref('')
  const fullscreen = ref(false)
  const serial = ref(0)
  const signedIn = ref(false)
  const evidence = ref('')
  const novel = import.meta.env.DEMO_NOVEL
  const groups = computed(() => program({ novel, connected: connected.value, signedIn: signedIn.value }))
  const steps = computed(() => groups.value.flatMap((g) => g.steps))
  const step = computed(() => steps.value.find((s) => s.id === id.value) || steps.value[0])
  const group = computed(() => groups.value[step.value.chapter])
  const position = computed(() => steps.value.indexOf(step.value))
  let bridge, ring, bindChild, controller
  async function locate() {
    if (!bridge || busy.value || evidence.value === 'checking') return
    controller?.abort()
    controller = new AbortController()
    const { signal } = controller
    evidence.value = 'checking'
    try {
      const found = await bridge.locate(signal)
      if (!signal.aborted) evidence.value = found ? 'matched' : 'changed'
    } catch (e) {
      if (signal.aborted) return
      evidence.value = ''
      message.value = e.message || '暂时无法查书。'
    }
  }

  function highlight() {
    ring?.cancel()
    if (!showText.value) return
    const target = bridge?.target(step.value.id)
    if (!target || !target.getClientRects().length) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const line = '0 0 0 2px white, 0 0 0 4px #191a1c'
    ring = target.animate(
      [{ boxShadow: line }, { boxShadow: line, offset: reduce ? 0.98 : 0.65 }, { boxShadow: 'none' }],
      { duration: 1800, easing: 'ease-out' },
    )
  }

  async function changeSession(value) {
    if (value === session.value && bridge) return
    if (bridge) await bridge.leave()
    bridge = null
    bindChild?.abort()
    const loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('手机页面没有载入，请点复位。')), 10500)
      const events = new AbortController()
      bindChild = {
        async ready(child) {
          if (!child.pinixTour) return
          const { signal } = events
          try {
            const client = await child.pinixTour
            if (signal.aborted) return
            child.addEventListener('keydown', (event) => onKey(event, true), { signal })
            child.addEventListener(
              'input',
              () => {
                if (id.value === 'trace') {
                  controller?.abort()
                  evidence.value = ''
                }
              },
              { signal },
            )
            bridge = client
            resolve()
          } catch (e) {
            reject(e)
          } finally {
            clearTimeout(timer)
          }
        },
        abort() {
          clearTimeout(timer)
          events.abort()
        },
      }
    })
    session.value = value
    serial.value++
    await loaded
  }

  function ready(child) {
    bindChild?.ready(child)
  }

  async function jump(dest, force = false) {
    if (busy.value && !force) return
    busy.value = true
    menu.value?.close()
    ring?.cancel()
    message.value = ''
    const label = steps.value.some((s) => s.id === dest) ? dest : 'intro'
    controller?.abort()
    evidence.value = ''
    id.value = label
    history.replaceState(null, '', '#' + label)
    try {
      await changeSession(connected.value && onlineSteps.has(label) ? 'community' : 'local')
      const result = await bridge.show(label)
      if (session.value === 'community') signedIn.value = result.signedIn
      await nextTick()
      await timeout(255)
      highlight()
    } catch (error) {
      message.value = error.message || '页面没有打开，请点复位。'
    } finally {
      busy.value = false
    }
  }
  function move(by) {
    const item = steps.value[position.value + by]
    if (item) return jump(item.id)
    if (by > 0) return jump('intro')
  }
  function toggleText() {
    showText.value = !showText.value
    ring?.cancel()
  }
  function openMenu() {
    menu.value.showModal()
    menu.value.querySelector('[aria-current="step"]')?.focus()
  }
  function onKey(event, inner = false) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      menu.value?.open ||
      event.target.closest?.(
        'textarea, input, select, [contenteditable]:not([contenteditable="false"]), [role="slider"]',
      )
    )
      return
    if (event.key === 'Escape' && !inner && !showText.value) toggleText()
    if (!showText.value && event.key.toLowerCase() !== 'm') return
    if (
      inner &&
      event.target.closest?.('input, button[role="radio"], [role="tablist"], .van-swipe, .leaflet-container') &&
      ['ArrowLeft', 'ArrowRight'].includes(event.key)
    )
      return
    if (['ArrowLeft', 'PageUp'].includes(event.key)) move(-1)
    else if (['ArrowRight', 'PageDown'].includes(event.key)) move(1)
    else if (event.key.toLowerCase() === 'm') openMenu()
    else return
    event.preventDefault()
  }
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      message.value = '浏览器未能全屏，可使用浏览器的全屏菜单。'
    }
  }
  function followHash() {
    if (route() !== id.value) void jump(route())
  }
  function updateFull() {
    fullscreen.value = !!document.fullscreenElement
  }
  onMounted(async () => {
    window.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', followHash)
    document.addEventListener('fullscreenchange', updateFull)
    const server = import.meta.env.VITE_PINAX_API_ORIGIN
    if (server) {
      try {
        const result = await fetch(server + '/api/community/health', {
          signal: AbortSignal.timeout(1800),
          redirect: 'error',
          credentials: 'omit',
        })
        connected.value = result.ok && (await result.json()).ok === true
      } catch {
        connected.value = false
      }
    }
    await jump(id.value, true)
  })
  onBeforeUnmount(() => {
    bindChild?.abort()
    controller?.abort()
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('hashchange', followHash)
    document.removeEventListener('fullscreenchange', updateFull)
  })
  function offline() {
    connected.value = false
    signedIn.value = false
    return jump(id.value)
  }

  return {
    groups,
    step,
    group,
    position,
    connected,
    session,
    showText,
    fullscreen,
    busy,
    message,
    move,
    jump,
    ready,
    toggleText,
    openMenu,
    toggleFull,
    offline,
    serial,
    evidence,
    locate,
  }
}
