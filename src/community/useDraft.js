import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { onBeforeRouteLeave, useRouter, useRoute } from 'vue-router'
import { useAssistantBack } from './usePageViewport'
import { me, card, data, api, refresh, newDraft, notice, sessionScope } from './state'
import { isCircleRoot, fandomList } from '../../community/fandoms.mjs'
import { publicConnections, publicationTags } from '../../shared/publicConnections'
import { alignPictures, placePicture } from '@pinax/core/contracts/communityPictures'
import { publicPolicy, excerptFrom, splitParagraphs } from '@pinax/core/contracts/communityPublication'

export const blankChapter = () => ({ id: crypto.randomUUID(), title: '', body: '' })
const localDraftPrefix = () => 'pinix.draft:' + sessionScope() + ':'
export function readLocalDraft(id) {
  try {
    return JSON.parse(localStorage.getItem(localDraftPrefix() + id) || 'null')
  } catch {
    return null
  }
}
export function removeLocalDraft(id) {
  try {
    localStorage.removeItem(localDraftPrefix() + id)
  } catch {
    // ignore storage errors
  }
}
export function localDraftSummaries() {
  const prefix = localDraftPrefix()
  const list = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k || !k.startsWith(prefix)) continue
      const item = JSON.parse(localStorage.getItem(k) || 'null')
      if (item?.id && item?.content) {
        list.push({
          id: item.id,
          title: item.content.title || '',
          revision: item.revision || 0,
          date: item.updatedAt || Date.now(),
          localOnly: !item.revision,
          dirty: Boolean(item.dirty),
        })
      }
    }
  } catch {
    // ignore storage errors
  }
  return list
}
function create(seed) {
  const book = card(seed.world)
  const kind = seed.kind || (book ? 'side_story' : 'world')
  return {
    title: '',
    kind,
    mode: seed.mode || 'free',
    world: book?.id || '',
    ai: 'human',
    ...(seed.prompt ? { writingPrompt: seed.prompt } : {}),
    fandoms: fandomList([...(card(seed.from?.id)?.fandoms || book?.fandoms || []), ...(seed.fandoms || [])]),
    tags: [],
    characters: seed.characters || [],
    related: seed.related || [],
    at: seed.at || (seed.from?.id === book?.id ? seed.from?.chapter || '' : ''),
    style: seed.style || '',
    excerpt: '',
    credit: '',
    complete: true,
    alternatives: [],
    diff: seed.premise ? [seed.premise] : [],
    from:
      seed.from || (book ? { id: book.id, version: book.version, chapter: '', paragraph: null } : undefined),
    chapters: [blankChapter()],
    objects: [],
    facts: [],
    images: [],
    cover: '',
    map: '',
    mapAt: '',
    recommend: seed.recommend || '',
    policy: { ...publicPolicy },
  }
}

export function useDraft() {
  const seed = newDraft.value || {}
  newDraft.value = null
  const initialIntent = {
    intent: seed.intent || '',
    referencePlacement: seed.referencePlacement || '',
    scenePrompt: seed.scenePrompt || '',
  }
  const route = useRoute(),
    router = useRouter()
  const owner = ref(me.value?.id)
  const wrongAccount = computed(() => !!owner.value && me.value?.id !== owner.value)
  const record = ref(seed.draft?.id || route.query.draft || crypto.randomUUID())
  const content = ref(create(seed)),
    revision = ref(0)
  const ready = ref(false),
    error = ref(''),
    status = ref(''),
    busy = ref(false),
    conflict = ref(false)
  const input = ref(null)
  const current = ref(0),
    chapter = computed(() => content.value.chapters[current.value])
  const isOriginal = computed(() => isCircleRoot(content.value))
  const edit = seed.edit || route.query.edit
  const book = computed(() => card(content.value.world))
  const excerpt = computed(() => excerptFrom(content.value.chapters[0].body, content.value.excerpt))
  let timer,
    localTimer,
    dirty = false,
    done = false,
    leaving = false,
    saving,
    mutationId = '',
    previousMutationId = ''
  const cursorKey = () => sessionScope() + ':draft:' + record.value
  let inFlight = ''
  function persistLocalNow() {
    clearTimeout(localTimer)
    if (done || wrongAccount.value || !ready.value || (!dirty && !inFlight)) return
    try {
      localStorage.setItem(
        localDraftPrefix() + record.value,
        JSON.stringify({
          id: record.value,
          revision: revision.value,
          content: content.value,
          mutationId,
          previousMutationId: inFlight || previousMutationId,
          dirty: dirty || Boolean(inFlight),
          updatedAt: Date.now(),
        }),
      )
      if (
        (dirty || inFlight) &&
        !leaving &&
        !busy.value &&
        route.path === '/write' &&
        route.query.draft !== record.value
      ) {
        void router.replace({ path: '/write', query: { draft: record.value } })
      }
      return true
    } catch {
      return false
    }
  }
  function scheduleLocalPersist() {
    clearTimeout(localTimer)
    localTimer = setTimeout(persistLocalNow, 150)
  }
  function saveCursor() {
    persistLocalNow()
    if (done || wrongAccount.value || !input.value || !revision.value || dirty || saving) return
    const { selectionStart: start, selectionEnd: end, scrollTop: top } = input.value
    sessionStorage.setItem(
      cursorKey(),
      JSON.stringify({ revision: revision.value, chapter: chapter.value.id, start, end, top }),
    )
  }
  async function load() {
    if (!me.value || wrongAccount.value) return
    owner.value = me.value.id
    error.value = ''
    const local = readLocalDraft(record.value)
    try {
      if (seed.draft || route.query.draft) {
        try {
          const draft = await api('/drafts/' + record.value)
          if (local?.dirty && local.content) {
            revision.value = local.revision ?? draft.revision
            content.value = local.content
            mutationId = local.mutationId || crypto.randomUUID()
            previousMutationId = local.previousMutationId || ''
            dirty = true
            status.value = '已恢复本地修改'
          } else {
            revision.value = draft.revision
            content.value = draft.content
            status.value = '已保存'
            if (local) removeLocalDraft(record.value)
          }
        } catch (fetchErr) {
          if (local?.content) {
            revision.value = local.revision || 0
            content.value = local.content
            mutationId = local.mutationId || crypto.randomUUID()
            previousMutationId = local.previousMutationId || ''
            dirty = true
            status.value = '离线草稿 · 待同步'
          } else {
            throw fetchErr
          }
        }
      } else if (edit) content.value = { ...create({}), ...(await api('/own/' + edit)) }
      for (const pic of content.value.images) {
        pic.placement ||= crypto.randomUUID()
        pic.links ||= []
        if (pic.after != null && !pic.anchor) {
          const section = content.value.chapters.find((c) => c.id === pic.chapter)
          const lines = splitParagraphs(section?.body || '')
          if (lines[pic.after]) placePicture(pic, lines, pic.after)
        }
      }
      const cursor = revision.value && JSON.parse(sessionStorage.getItem(cursorKey()) || 'null')
      const index =
        cursor?.revision === revision.value
          ? content.value.chapters.findIndex((c) => c.id === cursor.chapter)
          : -1
      if (index >= 0) current.value = index
      await nextTick()
      ready.value = true
      if (dirty) {
        persistLocalNow()
        clearTimeout(timer)
        timer = setTimeout(flush, 600)
      }
      if (index >= 0) {
        await nextTick()
        if (!input.value) return
        input.value.setSelectionRange(cursor.start, cursor.end)
        input.value.scrollTop = cursor.top
      }
    } catch (e) {
      error.value = e.message
    }
  }
  watch(
    content,
    () => {
      if (!ready.value || done) return
      dirty = true
      mutationId = crypto.randomUUID()
      status.value = '待保存'
      scheduleLocalPersist()
      clearTimeout(timer)
      timer = setTimeout(flush, 800)
    },
    { deep: true, flush: 'sync' },
  )
  async function flush() {
    clearTimeout(timer)
    if (saving) await saving
    if (wrongAccount.value) return false
    if (!dirty || done || !ready.value || conflict.value) return !dirty
    if (saving) return saving
    status.value = '保存中'
    dirty = false
    const sentMutationId = mutationId || (mutationId = crypto.randomUUID())
    const sentPreviousId = previousMutationId || undefined
    // Keep the edit recoverable until this exact mutation is acknowledged.
    inFlight = sentMutationId
    persistLocalNow()
    saving = (async () => {
      try {
        const result = await api('/drafts', {
          id: record.value,
          revision: revision.value,
          mutationId: sentMutationId,
          ...(sentPreviousId ? { previousMutationId: sentPreviousId } : {}),
          content: content.value,
        })
        if (wrongAccount.value) return false
        inFlight = ''
        revision.value = result.revision
        previousMutationId = ''
        if (!dirty) removeLocalDraft(record.value)
        else persistLocalNow()
        if (!leaving && !busy.value && route.path === '/write' && route.query.draft !== record.value) {
          void router.replace({ path: '/write', query: { draft: record.value } })
        }
        status.value = dirty ? '待保存' : '已保存'
        const list = data.value.drafts.filter((d) => d.id !== record.value)
        data.value = {
          ...data.value,
          drafts: [{ id: record.value, title: content.value.title, revision: result.revision }, ...list],
        }
        return true
      } catch (e) {
        dirty = true
        inFlight = ''
        if (e.status === 409) {
          conflict.value = true
          status.value = '版本冲突'
        } else {
          if (!previousMutationId) previousMutationId = sentMutationId
          status.value = '本地已存 · 重试保存'
        }
        if (!persistLocalNow()) status.value = '本机空间不足 · 重试保存'
        notice(e.message)
        return false
      } finally {
        saving = null
      }
    })()
    return saving
  }
  async function saveForVisual() {
    if (!revision.value && !saving) dirty = true
    if (!(await flush()) || dirty || done || conflict.value) throw Error('请先保存这份草稿。')
    return { draft: record.value, revision: revision.value }
  }
  function copyDraft() {
    const oldId = record.value
    revision.value = 0
    record.value = crypto.randomUUID()
    mutationId = crypto.randomUUID()
    previousMutationId = ''
    conflict.value = false
    dirty = true
    if (persistLocalNow()) removeLocalDraft(oldId)
    return flush()
  }
  async function publish() {
    if (busy.value || wrongAccount.value) return
    busy.value = true
    try {
      if (!(await flush()) || dirty) return
      const payload = JSON.parse(JSON.stringify(content.value))
      delete payload.alternatives
      delete payload.writingPrompt
      Object.assign(payload,publicationTags(payload.tags,payload.tagAt,payload.chapters))
      if(payload.connections){
        const archive=isOriginal.value?payload.objects:data.value.worlds[payload.world]?.objects || []
        const selected=publicConnections(payload.connections,payload.chapters,archive,payload.fandoms)
        delete payload.connections
        Object.assign(payload,selected)
      }
      payload.images = alignPictures(
        payload.images,
        new Map(payload.chapters.map((c) => [c.id, splitParagraphs(c.body)])),
      )
      payload.diff = payload.diff.map((t) => t.trim()).filter(Boolean)
      if (
        isOriginal.value ||
        !payload.diff.length ||
        ['recommendation', 'discussion', 'world'].includes(payload.kind)
      )
        payload.allowAdoption = false
      for (const part of payload.chapters) part.title = part.title.trim() || payload.title
      const result = await api('/publish', {
        ...payload,
        ...(revision.value ? { draft: record.value, revision: revision.value } : {}),
      })
      done = true
      removeLocalDraft(record.value)
      sessionStorage.removeItem(cursorKey())
      await refresh()
      notice('已发布')
      await router.replace(
        isOriginal.value && !payload.fandoms?.length ? '/world/' + result.id : '/read/' + result.id,
      )
    } catch (e) {
      notice(e.message)
    } finally {
      busy.value = false
    }
  }
  function background() {
    if (!document.hidden) return
    saveCursor()
    if (navigator.onLine && dirty && !saving) void flush().then(saveCursor)
  }
  function leave(e) {
    persistLocalNow()
    if (!done && (dirty || saving)) {
      e.preventDefault()
      e.returnValue = true
    }
  }
  useAssistantBack()
  onBeforeRouteLeave(async () => {
    if (busy.value && !done) return false
    if (done || (!dirty && !saving)) return true
    leaving = true
    if ((await flush()) && !dirty) return true
    const kept = persistLocalNow()
    if (kept && !conflict.value) {
      notice('已保留在本机，可从书架继续写。')
      return true
    }
    leaving = false
    if (!kept) notice('无法保存，请先保留正文或释放本机空间。')
    return false
  })
  onMounted(() => {
    void load()
    document.addEventListener('visibilitychange', background)
    window.addEventListener('beforeunload', leave)
    window.addEventListener('pagehide', saveCursor)
    window.addEventListener('online', flush)
  })
  watch(
    () => me.value?.id,
    (uid) => {
      if (uid && !ready.value) void load()
    },
  )
  onBeforeUnmount(() => {
    saveCursor()
    clearTimeout(timer)
    clearTimeout(localTimer)
    window.removeEventListener('pagehide', saveCursor)
    window.removeEventListener('online', flush)
    document.removeEventListener('visibilitychange', background)
    window.removeEventListener('beforeunload', leave)
  })
  return {
    input,
    record,
    saveForVisual,
    content,
    chapter,
    current,
    wrongAccount,
    ready,
    book,
    status,
    error,
    conflict,
    flush,
    copyDraft,
    busy,
    publish,
    excerpt,
    isOriginal,
    load,
    initialIntent,
  }
}
