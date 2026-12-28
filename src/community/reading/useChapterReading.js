import { computed, ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { card, data, readLink, me } from '../shell/runtime/scope'
import { rememberVisit } from '../shell/runtime/bookmarks'
import { readChapter, finish } from '../shell/runtime/reading'
import { notice, ui } from '../shell/runtime/navigation'
import { readKey } from '../../../community/content.mjs'
import { options } from '../shell/runtime/theme'
import { holdReadingLine } from './readingLine'
import { chapterLabel, storyWorld } from './public/readingChannels'
import { useReadingSample } from './useReadingSample'
import { useReaderViewport } from './useReaderViewport'

// This composable has the lifetime of one chapter at one edition. Reopening
// a comment or a placement within that chapter only changes the viewport.
export function useChapterReading() {
  const route = useRoute(),
    router = useRouter()
  const { id, chapter } = route.params
  const version = route.query.v
  const row = ref(null),
    error = ref(''),
    anchor = ref(null),
    panel = ref(''),
    end = ref(null),
    gallery = ref(null)
  const heading = ref(null)
  const { sample, branches, askOpinion, rate, reachedEnd } = useReadingSample(row, panel, anchor)
  const historyCopy = computed(() => card(id)?.version !== row.value.version)
  const fragment = computed(() => row.value?.paragraphs[anchor.value])
  const refsPanel = ref()
  const {
    peek,
    hideBar,
    resume,
    revisit,
    selection,
    toggleBar,
    once,
    showImages,
    required,
    pictures,
    plates,
    positions,
    register,
    loaded,
    rememberOffer,
    restorePosition,
    goToPicture,
    returnTo,
  } = useReaderViewport(row, end, complete, () => !!(panel.value || refsPanel.value?.open || gallery.value?.preview || ui.panel))
  const pictureEvents = {
    open: (index) => gallery.value?.zoom(index),
    register,
    loaded,
    select: (id) => refsPanel.value?.show(id),
  }
  function inspectEntity(payload) {
    refsPanel.value?.show(payload.id, payload)
  }
  const refreshImages = () => load(true, row.value.version)
  const activePicture = ref(null)
  function selectVersion(target) {
    panel.value = ''
    router.push(readLink(row.value, '', target === card(id)?.version ? '' : target))
  }
  let previousTop = 0
  const cancel = new AbortController()
  const excerpt = ref('')
  function paragraphMenu(event, i) {
    if (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents || !window.getSelection()?.isCollapsed) return
    event.preventDefault()
    open('tools', i)
  }
  function open(name, i = null) {
    if (panel.value || gallery.value?.preview || ui.panel) return
    excerpt.value = selection.value?.index === i ? selection.value.text : ''
    if (excerpt.value) window.getSelection()?.removeAllRanges()
    previousTop = window.scrollY
    anchor.value = i
    if (i != null) positions.get(i)?.focus({ preventScroll: true })
    panel.value = name
  }
  function showPassage() {
    if (anchor.value == null || !panel.value) return
    const el = positions.get(anchor.value)
    const top = el.getBoundingClientRect().top + window.scrollY
    const gap = Math.max(60, (innerHeight * 0.38 - el.clientHeight) * 0.5)
    window.scrollTo({
      top: top - gap,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  watch(panel, async (name, _, cleanup) => {
    if (name === 'text') {
      const restore = holdReadingLine(positions)
      if (restore) cleanup(watch(options, restore, { flush: 'post' }))
    }
    if (!name) activePicture.value = null
    if (name) {
      await nextTick()
      showPassage()
    } else if (anchor.value !== null) {
      window.scrollTo({ top: previousTop, behavior: 'instant' })
      positions.get(anchor.value)?.focus({ preventScroll: true })
      anchor.value = null
    }
  })
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        (excerpt.value || fragment.value) + '\n——' + row.value.author + '《' + row.value.title + '》',
      )
      notice('已复制摘录与署名')
      panel.value = ''
    } catch {
      notice('请允许使用剪贴板')
    }
  }
  async function showPageImages() {
    once.value = true
    await nextTick()
    goToPicture(route.query.picture)
  }
  function jump() {
    const idx = route.query.p
    restorePosition(idx, route.query.picture)
    if (route.query.discuss) open('comments', idx == null ? null : Number(idx))
  }
  watch(
    [() => route.query.p, () => route.query.discuss, () => route.query.picture, () => route.query.comment, () => route.query.peek],
    ([paragraph, discuss, picture, , preview]) => {
      if (id !== route.params.id || chapter !== route.params.chapter || route.query.v !== version) return
      peek.value = preview === '1'
      if (row.value && (paragraph != null || discuss || picture)) jump()
    },
    { flush: 'post' },
  )
  async function complete() {
    if (peek.value || document.hidden || cancel.signal.aborted) return
    try {
      const current = row.value
      const key = readKey(current, current.chapter)
      const first = !data.value.progress[key]
      await finish(current, sample())
      if (first && !cancel.signal.aborted && !ui.problem) await load(true, current.version)
      if (!cancel.signal.aborted) reachedEnd()
      return true
    } catch (e) {
      notice(e.message)
    }
  }
  let request = 0
  async function load(reload = false, edition = version) {
    const run = ++request
    error.value = ''
    try {
      const result = await readChapter(id, chapter, edition, cancel.signal)
      if (run !== request || cancel.signal.aborted) return
      row.value = result
      if (reload) return true
      if (!peek.value && !route.query.discuss && !route.query.comment && !historyCopy.value) {
        try {
          rememberVisit(result)
        } catch {
          notice('本机无法保存浏览记录')
        }
      }
      await nextTick()
      requestAnimationFrame(() => {
        if (!cancel.signal.aborted && run === request) jump()
      })
    } catch (e) {
      if (!cancel.signal.aborted && run === request) {
        if (reload) notice(e.message)
        else error.value = e.message
      }
    }
  }
  watch(
    () => me.value?.id,
    () => {
      if (row.value) void load(true, row.value.version)
    },
  )
  watch(
    () => card(id),
    (item, previous) => {
      if (previous && !item && !ui.problem && row.value) {
        panel.value = ''
        router.replace('/')
      }
    },
  )
  function navigate(ch) {
    panel.value = ''
    router.push(readLink(row.value, ch.id, historyCopy.value ? row.value.version : ''))
  }
  onMounted(() => void load())
  onBeforeUnmount(() => cancel.abort())
  return {
    route, id, row, chapterLabel, isWorld: computed(() => storyWorld(row.value)), error, anchor, panel, end, gallery, heading, branches, askOpinion, rate,
    refsPanel, peek, hideBar, resume, revisit, selection, toggleBar, showImages, required, pictures, plates,
    positions, rememberOffer, returnTo, pictureEvents, inspectEntity, refreshImages, activePicture, selectVersion,
    paragraphMenu, open, copy, showPageImages, load, navigate, historyCopy, ui,
  }
}
