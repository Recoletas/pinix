import { computed, onBeforeUnmount, shallowRef } from 'vue'
import Panzoom from '@panzoom/panzoom'

// One camera for the painted map and the relationship drawing. Anchors are
// fractions of the unscaled sheet. Labels live in screen space above it.
export function useWorldCamera() {
  const frame = shallowRef()
  const max = 5
  let lens, surface, observer, events, rect
  const scale = computed(() => frame.value?.k || 1)
  function detach() {
    observer?.disconnect()
    events?.abort()
    lens?.destroy()
    lens = undefined
    frame.value = undefined
  }
  onBeforeUnmount(detach)

  function attach(sheet, initial, saved) {
    detach()
    const target = sheet.parentElement
    const measure = () => ({
      width: target.clientWidth,
      height: target.clientHeight,
      sw: sheet.clientWidth,
      sh: sheet.clientHeight,
    })
    rect = measure()
    if (!rect.width || !rect.height) return
    surface = target
    events = new AbortController()
    const { signal } = events
    const view = saved?.center ? saved : initial
    const k = view?.scale || 1
    const [u, v] = view?.center || [0.5, 0.5]
    // Panzoom constrains the initial pan before its first paint. Prime the
    // scale so it measures the actual sheet and doesn't shift a restored view.
    sheet.style.transform = 'scale(' + k + ')'
    lens = Panzoom(sheet, {
      canvas: true,
      contain: 'outside',
      minScale: 1,
      maxScale: max,
      cursor: 'grab',
      startScale: k,
      ...origin(u, v, k),
      setTransform(el, state, options) {
        if (signal.aborted) return
        // Panzoom queues scale and pan separately in one frame. Publish only
        // its final transform so a pin is never located against a stale crop.
        const { x, y, scale: k } = state
        const pan = lens.getPan()
        if (x !== pan.x || y !== pan.y || k !== lens.getScale()) return
        Panzoom.defaultOptions.setTransform(el, state, options)
        const { width, height, sw, sh } = rect
        const mid = [0.5 - x / sw + (width - sw) / (2 * sw * k), 0.5 - y / sh + (height - sh) / (2 * sh * k)]
        // The smaller inset can clamp the same location near an edge.
        // Drawing that crop must not replace the reader's last position.
        if (saved && (frame.value || !saved.center)) Object.assign(saved, { center: mid, scale: k })
        frame.value = { ...rect, k, mid }
      },
    })
    center(u, v, k)
    // A pointer can start on a label. Suppress only the click following a
    // drag or pinch, leaving ordinary taps and keyboard activation intact.
    let start, moved
    target.addEventListener(
      'pointerdown',
      (e) => {
        start = e
        moved = !e.isPrimary
      },
      { signal },
    )
    target.addEventListener(
      'pointermove',
      (e) => {
        if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 6) moved = true
      },
      { signal },
    )
    target.addEventListener(
      'click',
      (e) => {
        if (moved && e.detail) {
          e.stopPropagation()
          e.preventDefault()
        }
      },
      { signal, capture: true },
    )
    target.addEventListener('wheel', (e) => lens.zoomWithWheel(e), { signal, passive: false })
    target.addEventListener(
      'dblclick',
      (e) => {
        if (!e.target.closest('button')) lens.zoomToPoint(Math.min(max, scale.value * 1.6), e)
      },
      { signal },
    )
    target.addEventListener('keydown', key, { signal })
    observer = new ResizeObserver(() => {
      const next = measure()
      if (!next.width || !next.height || Object.keys(next).every((key) => next[key] === rect[key])) return
      rect = next
      const focus = frame.value?.mid || [u, v]
      center(...focus, lens.getScale())
    })
    observer.observe(target)
  }
  function project(u, v) {
    const { mid, k, width, height, sw, sh } = frame.value
    return {
      x: Math.round(width / 2 + (u - mid[0]) * sw * k),
      y: Math.round(height / 2 + (v - mid[1]) * sh * k),
    }
  }
  // Panzoom uses a sheet-centred transform with the unscaled top-left
  // at (0,0). The detail view can be taller than a landscape overview.
  function origin(u, v, k) {
    const { sw, sh, width, height } = rect
    function offset(t, sheet, viewport) {
      const limit = (sheet - viewport / k) / 2
      return (viewport - sheet) / (2 * k) + Math.max(-limit, Math.min(limit, (0.5 - t) * sheet))
    }
    return { startX: offset(u, sw, width), startY: offset(v, sh, height) }
  }
  function center(u = 0.5, v = 0.5, k = 1) {
    const point = origin(u, v, k)
    lens.setOptions(point)
    lens.reset({ ...point, startScale: k, animate: false, contain: undefined })
  }
  function zoom(step, at) {
    const next = Math.min(max, Math.max(1, lens.getScale() * 2 ** step))
    if (!at) return lens.zoom(next)
    const { left, top } = surface.getBoundingClientRect()
    lens.zoomToPoint(next, { clientX: left + at.x, clientY: top + at.y })
  }
  function key(e) {
    if (e.target !== surface) return
    const arrows = { ArrowLeft: [1, 0], ArrowUp: [0, 1], ArrowRight: [-1, 0], ArrowDown: [0, -1] }
    if (e.key === '+' || e.key === '=') zoom(1)
    else if (e.key === '-') zoom(-1)
    else if (e.key === 'Home') center()
    else if (Object.hasOwn(arrows, e.key)) {
      const [x, y] = arrows[e.key]
      lens.pan((x * 64) / scale.value, (y * 64) / scale.value, { relative: true })
    } else return
    e.preventDefault()
  }
  return { frame, scale, max, attach, detach, project, center, zoom }
}
