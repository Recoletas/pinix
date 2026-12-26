import { computed, ref, watch, onScopeDispose } from 'vue'
import { imageUrl, myPreferences, temporary, readingScope, card } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import { changeTaste } from '../shell/runtime/actions'
import { reportPosition, latestPosition } from '../shell/runtime/positions'
import { observe } from './public/readingStudy'

export function useReaderPictures(row, end, complete, peek, covered) {
  const once = ref(false)
  const showImages = computed(() => !options.pure || once.value)
  watch(
    () => options.pure,
    () => {
      once.value = false
    },
  )
  const required = computed(
    () =>
      row.value &&
      (!row.value.paragraphs.length ||
        (row.value.media.length > 0 && ['comic', 'illustration'].includes(row.value.kind))),
  )
  const pictures = computed(() =>
    (row.value?.media || []).map((p, index) => ({ ...p, index, src: imageUrl(p.url) })),
  )
  const plates = computed(() => {
    const groups = new Map()
    for (const pic of pictures.value) {
      const key = pic.after ?? -1
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(pic)
    }
    return groups
  })
  const ready = ref(new Set())
  function loaded({ placement, ok }) {
    if (ok) ready.value.add(placement)
    else ready.value.delete(placement)
  }
  const readable = computed(
    () =>
      !required.value ||
      (showImages.value &&
        pictures.value.length > 0 &&
        pictures.value.every((pic) => ready.value.has(pic.placement))),
  )
  const finished = ref(false)
  const figures = new Map()
  const positions = new Map()
  function register({ placement, element }) {
    if (element) figures.set(placement, element)
    else figures.delete(placement)
  }
  // Observe the last frame only *after* all mandatory frames have loaded. A failed
  // request or an off-screen layout placeholder never counts as a comic page.
  let submitting = false
  const visible = ref(!document.hidden)
  const visibility = () => {
    visible.value = !document.hidden
  }
  document.addEventListener('visibilitychange', visibility)
  onScopeDispose(() => document.removeEventListener('visibilitychange', visibility))
  // A short chapter may reach the end before it has been read. Measure only
  // visible time over the text and wait for both milestones, in either order.
  const qualified = ref(false)
  const learning = () => !peek.value && !temporary.value && !myPreferences.value.paused &&
    !covered() && visible.value && readable.value
  let elapsed = 0, middle = false
  watch([end, learning, readingScope], ([bottom, active, scope], prev, cleanup) => {
    if (bottom !== prev[0] || scope !== prev[2]) {
      elapsed = 0
      middle = qualified.value = false
    }
    if (!bottom || !active || !positions.size || qualified.value) return
    const midpoint = positions.get(Math.floor(positions.size / 2))
    const body = midpoint.closest('article')
    let entered, timer
    const pause = () => {
      clearTimeout(timer)
      if (entered != null) elapsed += performance.now() - entered
      entered = null
    }
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === midpoint && e.isIntersecting) middle = true
        if (e.target !== body) continue
        if (e.isIntersecting) entered = performance.now()
        else pause()
      }
      if (entered == null || !middle) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        observer.disconnect()
        qualified.value = true
      }, 8000 - elapsed - (performance.now() - entered))
    }, { rootMargin: '-52px 0px -56px' })
    observer.observe(body)
    observer.observe(midpoint)
    cleanup(() => { observer.disconnect(); pause() })
  }, { flush: 'post', immediate: true })
  watch([finished, qualified], ([done, read]) => {
    if (!done || !read || !learning()) return
    const { id, version } = row.value
    const work = card(id)
    if (work?.version !== version) return
    if (work.chapters[0]?.id === row.value.chapter) observe({ firstChapter: 1 })
    if (myPreferences.value.trail?.some((e) => e.version === version)) return
    void changeTaste({ taste: { id, version, choice: 'read' } })
  })
  watch(
    [end, readable, visible, finished, () => pictures.value.at(-1)?.placement, peek],
    ([bottom, canRead, active, done, last], _, cleanup) => {
      if (!bottom || !canRead || !active || done || peek.value) return
      const frame = required.value && figures.get(last)
      if (required.value && !frame) return
      let reached = !frame,
        atBottom = false,
        timer
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.target === frame && entry.isIntersecting) reached = true
          if (entry.target === bottom) atBottom = entry.isIntersecting
        }
        clearTimeout(timer)
        if (atBottom && reached)
          timer = setTimeout(async () => {
            if (document.hidden || submitting || finished.value || !readable.value) return
            submitting = true
            try {
              finished.value = await complete()
            } finally {
              submitting = false
            }
          }, 550)
      })
      if (frame) observer.observe(frame)
      observer.observe(bottom)
      cleanup(() => {
        observer.disconnect()
        clearTimeout(timer)
      })
    },
    { flush: 'post' },
  )
  function storageKey() {
    return 'pinix.bookmark.' + readingScope() + ':' + row.value.id + ':' + row.value.chapter
  }
  let settledY, reader
  function savePosition(keepalive = false, force = false) {
    if (peek.value || !row.value || reader !== readingScope() || (!force && settledY === window.scrollY)) return
    if (card(row.value.id)?.version !== row.value.version) return
    const visible = []
    for (const [index, el] of positions) visible.push({ index, el })
    for (const [placement, el] of figures) visible.push({ placement, el })
    const entry =
      visible
        .map(({ el, ...where }) => ({ ...where, rect: el.getBoundingClientRect() }))
        .filter((e) => e.rect.bottom > 60)
        .sort((a, b) => a.rect.top - b.rect.top)[0] || visible.at(-1)
    if (!entry) return
    settledY = window.scrollY
    // Discussion and continuation artwork below the chapter must not lower its read percentage.
    const chapterBottom = end.value.getBoundingClientRect().top + window.scrollY
    const maxScroll = Math.max(1, chapterBottom - window.innerHeight)
    const ratio = Math.min(1, Math.max(0, Number((window.scrollY / maxScroll).toFixed(3))))
    if (!temporary.value) {
      try {
        localStorage.setItem(
          storageKey(),
          JSON.stringify({
            version: row.value.version,
            index: entry.index,
            placement: entry.placement,
            offset: entry.rect?.top ?? 60,
          }),
        )
      } catch {
        // ignore storage errors
      }
    }
    const snippetText =
      entry.index != null && row.value.paragraphs?.[entry.index]
        ? Array.from(row.value.paragraphs[entry.index]).slice(0, 56).join('') +
          (row.value.paragraphs[entry.index].length > 56 ? '…' : '')
        : ''
    reportPosition(
      row.value,
      { paragraph: entry.index ?? null, placement: entry.placement ?? null, ratio, snippet: snippetText },
      keepalive,
    )
  }
  let scrollTimer
  function onScroll() {
    if (!row.value) return
    clearTimeout(scrollTimer)
    scrollTimer = setTimeout(() => savePosition(false), 1200)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScopeDispose(() => {
    clearTimeout(scrollTimer)
    window.removeEventListener('scroll', onScroll)
  })
  function returnTo(i) {
    const target = positions.get(i)
    if (!target) return
    // Keep whole preceding paragraphs as context. Don't cut a line under the reading bar.
    const room = Math.min(innerHeight * 0.22, innerHeight * 0.8 - target.offsetHeight)
    let first = target
    while (first.previousElementSibling?.matches('p.prose')) {
      const previous = first.previousElementSibling
      if (target.offsetTop - previous.offsetTop > room) break
      first = previous
    }
    first.scrollIntoView({ block: 'start', behavior: 'instant' })
    target.focus({ preventScroll: true })
  }
  function goToPicture(placement) {
    const picture = figures.get(placement)
    if (!picture) return false
    picture.scrollIntoView({ block: 'center', behavior: 'instant' })
    return true
  }
  // Keep the return point on this history entry, separate from the book's saved paragraph.
  function rememberOffer(event) {
    const link = event.target.closest('[data-offer]')
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return
    const offer = {
      reader: readingScope(), version: row.value.version, chapter: row.value.chapter,
      id: link.dataset.offer, offset: link.getBoundingClientRect().top,
      expanded: !!event.currentTarget.querySelector('.continuation [aria-expanded=true]'),
    }
    history.replaceState({ ...history.state, offer }, '')
  }
  function restorePosition(idx, placement) {
    if (!row.value) return
    reader = readingScope()
    const offer = history.state?.offer
    if (offer && offer.reader === reader && offer.version === row.value.version && offer.chapter === row.value.chapter) {
      history.replaceState({ ...history.state, offer: null }, '')
      const link = document.querySelector('.reader [data-offer="' + CSS.escape(offer.id) + '"]')
      if (link) {
        window.scrollBy({ top: link.getBoundingClientRect().top - offer.offset, behavior: 'instant' })
        link.focus({ preventScroll: true })
        settledY = window.scrollY
        return
      }
    }
    if (placement && goToPicture(placement)) {
      settledY = window.scrollY
      return
    }
    if (idx != null) {
      returnTo(Number(idx))
      settledY = window.scrollY
      return
    }
    settledY = window.scrollY
    if (peek.value) return
    const latest = latestPosition(row.value)
    if (temporary.value && !latest) return
    let saved = null
    try {
      saved = JSON.parse(localStorage.getItem(storageKey()) || 'null')
    } catch {
      saved = null
    }
    if (temporary.value || saved?.version !== row.value.version) saved = null
    const resume = latest?.chapter === row.value.chapter ? latest : null
    const fromServer =
      resume &&
      (resume.paragraph !== (saved?.index ?? null) || resume.placement !== (saved?.placement ?? null))
    const point = fromServer ? { index: resume.paragraph, placement: resume.placement, offset: 60 } : saved
    if (!point) return
    const el = point.placement ? figures.get(point.placement) : positions.get(point.index)
    if (el) {
      window.scrollBy({ top: el.getBoundingClientRect().top - point.offset, behavior: 'instant' })
      settledY = window.scrollY
    }
  }

  return {
    once,
    showImages,
    required,
    pictures,
    plates,
    loaded,
    register,
    positions,
    savePosition,
    rememberOffer,
    restorePosition,
    goToPicture,
    returnTo,
  }
}
