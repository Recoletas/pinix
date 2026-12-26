import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { onBeforeRouteLeave, useRouter, useRoute } from 'vue-router'
import { useAssistantBack } from '../../shell/runtime/usePageViewport'
import { me, card, data, sessionScope } from '../../shell/runtime/scope'
import { signedIn } from '../../shell/runtime/actions'
import { api, refresh, clearSession } from '../../shell/runtime/session'
import { newDraft, notice } from '../../shell/runtime/navigation'
import { isCircleRoot } from '../../../../community/fandoms.mjs'
import { excerptFrom } from '@pinax/core/contracts/communityPublication'
import { newSubmission, preparePictures, publication } from '../../../services/community/submission'
import { submissionBuffer } from '../../../services/community/submissionBuffer'
import { drafts } from '../public/drafts'

export function useSubmission() {
  const buffer = submissionBuffer()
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
  const content = ref(newSubmission(seed, card)),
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
    done = false,
    leaving = false,
    saving
  const cursorKey = () => sessionScope() + ':draft:' + record.value
  function persistLocalNow() {
    clearTimeout(localTimer)
    if (done || wrongAccount.value || !ready.value || !buffer.pending) return
    try {
      drafts().save(buffer.snapshot(record.value, revision.value, content.value))
      if (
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
    if (done || wrongAccount.value || !input.value || !revision.value || buffer.dirty || saving) return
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
    try {
      const local = drafts().read(record.value)
      if (seed.draft || route.query.draft) {
        try {
          const draft = await api('/drafts/' + record.value)
          if (local?.dirty && local.content) {
            revision.value = local.revision ?? draft.revision
            content.value = local.content
            buffer.restore(local)
            status.value = '已恢复本地修改'
          } else {
            revision.value = draft.revision
            content.value = draft.content
            status.value = '已保存'
            if (local) drafts().remove(record.value)
          }
        } catch (fetchErr) {
          if (local?.content) {
            revision.value = local.revision || 0
            content.value = local.content
            buffer.restore(local)
            status.value = '离线草稿 · 待同步'
          } else {
            throw fetchErr
          }
        }
      } else if (edit) content.value = { ...newSubmission({}, card), ...(await api('/own/' + edit)) }
      preparePictures(content.value)
      const cursor = revision.value && JSON.parse(sessionStorage.getItem(cursorKey()) || 'null')
      const index =
        cursor?.revision === revision.value
          ? content.value.chapters.findIndex((c) => c.id === cursor.chapter)
          : -1
      if (index >= 0) current.value = index
      await nextTick()
      ready.value = true
      if (buffer.dirty) {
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
      buffer.edit()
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
    if (!buffer.dirty || done || !ready.value || conflict.value) return !buffer.dirty
    if (saving) return saving
    status.value = '保存中'
    const request = buffer.send(record.value, revision.value, content.value)
    persistLocalNow()
    saving = (async () => {
      try {
        const result = await api('/drafts', request)
        if (wrongAccount.value) return false
        buffer.acknowledge()
        revision.value = result.revision
        if (!buffer.dirty) drafts().remove(record.value)
        else persistLocalNow()
        if (!leaving && !busy.value && route.path === '/write' && route.query.draft !== record.value) {
          void router.replace({ path: '/write', query: { draft: record.value } })
        }
        status.value = buffer.dirty ? '待保存' : '已保存'
        const list = data.value.drafts.filter((d) => d.id !== record.value)
        data.value = {
          ...data.value,
          drafts: [{ id: record.value, title: request.content.title, revision: result.revision }, ...list],
        }
        return true
      } catch (e) {
        buffer.retry()
        if (e.status === 409) {
          conflict.value = true
          status.value = '版本冲突'
        } else {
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
    if (!revision.value && !buffer.pending) buffer.edit()
    if (!(await flush()) || buffer.dirty || done || conflict.value) throw Error('请先保存这份草稿。')
    return { draft: record.value, revision: revision.value }
  }
  function copyDraft() {
    const oldId = record.value
    revision.value = 0
    record.value = crypto.randomUUID()
    buffer.restore()
    buffer.edit()
    conflict.value = false
    if (persistLocalNow()) drafts().remove(oldId)
    return flush()
  }
  async function publish() {
    if (busy.value || wrongAccount.value) return
    busy.value = true
    try {
      if (!(await flush()) || buffer.dirty) return
      const payload = publication(content.value, isOriginal.value, data.value.worlds)
      const result = await api('/publish', {
        ...payload,
        ...(revision.value ? { draft: record.value, revision: revision.value } : {}),
      })
      done = true
      drafts().remove(record.value)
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
    if (navigator.onLine && buffer.dirty && !saving) void flush().then(saveCursor)
  }
  function leave(e) {
    persistLocalNow()
    if (!done && (buffer.dirty || saving)) {
      e.preventDefault()
      e.returnValue = true
    }
  }
  useAssistantBack()
  onBeforeRouteLeave(async () => {
    if (busy.value && !done) return false
    if (done || (!buffer.dirty && !saving)) return true
    leaving = true
    if ((await flush()) && !buffer.dirty) return true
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
  async function signedInAgain() {
    try {
      await api('/logout', {})
      await clearSession()
      signedIn()
    } catch (e) {
      notice(e.message)
    }
  }
  return {
    me, signedIn, signedInAgain,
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
