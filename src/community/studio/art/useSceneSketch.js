import { computed, ref, shallowRef, onScopeDispose, watch } from 'vue'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { addNote } from '../../../services/writing/manuscriptWorld'
import { assistantContext, checkSelection } from '../../../services/writing/selectedEvidence'
import { relatedEntries } from '../../../services/writing/worldPassages'
import {
  sketchPassage,
  sketchMatches,
  sketchImage,
  takeSketch,
  previewFrame,
} from '../../../services/writing/sceneSketch'
import { api, refresh } from '../../shell/runtime/session'
import { me, sessionScope, imageUrl, preview } from '../../shell/runtime/scope'
import { notice, ui } from '../../shell/runtime/navigation'
import { useVisualJobs } from './useVisualJobs'

export function useSceneSketch(props, emit) {
  const row = props.chapter
  const { selection, photo } = props.initial
  const passage = sketchPassage(row, selection, props.initial.omitText)
  const kind = ref(props.initial.kind),
    world = shallowRef(),
    error = ref(''),
    owner = ref('')
  const refs = shallowRef([]),
    selected = ref(''),
    frame = ref(''),
    loading = ref(false)
  const before = ref(false),
    after = ref(false),
    instruction = ref(props.initial.instruction || ''),
    appearance = ref('')
  const saving = ref(false),
    focus = ref(''),
    picture = ref(''),
    preparing = ref(false)
  const online = ref(navigator.onLine),
    lastFrame = shallowRef()
  const cards = computed(() =>
    world.value?.ctx
      ? relatedEntries(world.value.entries, world.value.ctx)
          .map((m) => m.entry)
          .filter((e) => ['location', 'character'].includes(e.type))
      : [],
  )
  const album = shallowRef()
  function addFrame(url) {
    album.value = { id: 'album', title: '本次选图', url }
    selected.value = 'album'
  }
  if (props.initial.frame) addFrame(props.initial.frame)
  const choices = computed(() => {
    const candidates = new Map(
      row.photos.map((p, i) => [p.hash, { id: p.hash, title: '参考图 ' + (i + 1), photo: p }]),
    )
    for (const e of cards.value) {
      const item = world.value.photos.find((p) => p.hash === e.referenceHash)
      if (item) candidates.set(item.hash, { id: item.hash, photo: item, title: e.name })
    }
    if (album.value) candidates.set('album', album.value)
    return [...candidates.values(), ...refs.value]
  })
  const reference = computed(() => choices.value.find((r) => r.id === selected.value))
  const account = computed(() => (me.value && !preview.value ? sessionScope() : ''))
  const ready = computed(() => Boolean(world.value && owner.value))
  const scope = computed(() =>
    sha256HexOfText(
      JSON.stringify(props.standalone ? [owner.value, 'writing'] : [owner.value, row.bookId, row.id]),
    ),
  )
  let alive = true,
    loginRequested = false
  function networkChanged() {
    online.value = navigator.onLine
    if (online.value && !ready.value) void connect()
  }
  window.addEventListener('online', networkChanged)
  window.addEventListener('offline', networkChanged)
  onScopeDispose(() => {
    alive = false
    window.removeEventListener('online', networkChanged)
    window.removeEventListener('offline', networkChanged)
  })
  const jobs = useVisualJobs({
    scene: true,
    record: scope,
    ready,
    wrongAccount: computed(() => owner.value !== account.value),
    async saveForVisual() {
      await verify()
      return {
        scene: scope.value,
        revision: row.value.revision ?? 0,
        world: world.value.target.worldRevision,
      }
    },
  })
  const model = computed(() => (kind.value === 'draw' ? jobs.tasks.drawing : jobs.tasks.vision))
  const job = computed(() => jobs.tasks.jobs.find((j) => j.id === focus.value))
  const compared = computed(() => (lastFrame.value?.id === focus.value ? lastFrame.value.frame : ''))
  const valid = computed(() => job.value && sketchMatches(job.value.details, passage, world.value?.target))
  function choose(key) {
    if (jobs.busy || saving.value) return
    if (kind.value !== key) instruction.value = ''
    kind.value = key
    focus.value = error.value = ''
    if (key === 'draw' && !model.value?.reference) selected.value = ''
    if (key !== 'draw' && !selected.value && choices.value.length === 1) selected.value = choices.value[0].id
  }
  watch(
    reference,
    async (current) => {
      frame.value = ''
      loading.value = false
      if (!current) return
      if (current.url) {
        frame.value = current.url
        return
      }
      loading.value = true
      try {
        const pixels = await previewFrame(current.photo)
        if (alive && current === reference.value) frame.value = pixels
      } catch (e) {
        if (current === reference.value) error.value = e.message
      } finally {
        if (!reference.value || current === reference.value || reference.value?.url) loading.value = false
      }
    },
    { immediate: true },
  )
  watch(
    () => (job.value?.kind === 'draw' && job.value?.state === 'ready' ? job.value.id : ''),
    async (id) => {
      picture.value = ''
      if (!id) return
      try {
        const img = await api('/visual/' + id + '/image')
        if (alive && id === job.value?.id) picture.value = img.data
      } catch (e) {
        if (id === job.value?.id) error.value = e.message
      }
    },
  )
  watch(account, async (user) => {
    if (user && loginRequested) {
      loginRequested = false
      return connect()
    }
    if (owner.value && owner.value !== user) {
      refs.value = []
      album.value = undefined
      owner.value = focus.value = selected.value = ''
      error.value = '账号已切换，请重新打开。'
    }
  })
  async function connect(login = false) {
    if (preparing.value) return
    error.value = ''
    preparing.value = true
    try {
      if (!world.value) {
        world.value = await assistantContext(row, selection)
        if (photo) selected.value = photo.hash
      }
      if (!alive || preview.value || !navigator.onLine) return
      if (!me.value && !ui.ready) await refresh()
      if (!alive) return
      if (!account.value) {
        if (ui.problem) throw Error(ui.problem)
        if (login) {
          loginRequested = true
          ui.authMode = 'login'
          ui.panel = 'account'
        }
        return
      }
      const user = account.value
      if (world.value.visualSource) {
        const source = await api('/context', world.value.visualSource)
        if (!source.policy.ai || !source.policy.fork) throw Error('原作未开放二创或 AI 辅助。')
        if (!alive || user !== account.value) return
        refs.value = source.references.map((r, i) => ({
          id: 'work-' + r.placement,
          placement: r.placement,
          title: r.caption || '原作图 ' + (i + 1),
          url: imageUrl(r.url),
        }))
      }
      if (owner.value === user) await jobs.refresh()
      else owner.value = user
    } catch (e) {
      error.value = e.message
    } finally {
      preparing.value = false
    }
  }
  void connect()
  async function verify(result) {
    await checkSelection(world.value, [])
    if (
      !alive ||
      !owner.value ||
      owner.value !== account.value ||
      !props.matches() ||
      (result && (result !== job.value || !valid.value))
    )
      throw Error('原文、选段或账号已变化，请重新核对。')
  }
  async function run(fn) {
    if (saving.value) return
    error.value = ''
    saving.value = true
    try {
      await fn()
    } catch (e) {
      error.value = e.message
    } finally {
      saving.value = false
    }
  }
  async function submit() {
    error.value = ''
    try {
      const src = reference.value
      const input = {
        kind: kind.value,
        text: passage.text,
        start: passage.start,
        model: model.value.model,
        ...(world.value.visualSource && { source: world.value.visualSource }),
        appearance: appearance.value.trim(),
        instruction: instruction.value.trim(),
        ...(kind.value === 'write' && {
          before: before.value ? passage.before : '',
          after: after.value ? passage.after : '',
        }),
      }
      if (src) {
        if (!frame.value) throw Error('参考图还没有加载。')
        input.reference = src.placement
          ? { placement: src.placement }
          : { preview: frame.value.split(',')[1] }
      }
      const result = await jobs.submit(input, passage.text)
      if (!result || !alive) return
      if (src) lastFrame.value = { id: result.id, frame: frame.value }
      focus.value = result.id
      await verify()
    } catch (e) {
      error.value = e.message
    }
  }
  function take(inline) {
    const result = job.value
    return run(async () => {
      const file = await sketchImage(picture.value)
      await verify(result)
      if (!(await props.apply((list) => takeSketch(list, file, inline && passage.layout))))
        throw Error('配图未能保存到本机。')
      if (owner.value === account.value) await jobs.dismiss(result.id)
      if (alive) emit('done', inline ? 'read' : '')
    })
  }
  function rewrite() {
    const result = job.value
    return run(async () => {
      await verify(result)
      await props.applyTrial({
        start: passage.start,
        end: passage.end,
        mode: 'rewrite',
        text: result.result.text,
      })
      await jobs.dismiss(result.id)
    })
  }
  function annotate(entry, note) {
    const result = job.value
    return run(async () => {
      await verify(result)
      await addNote(world.value, entry, 'author_notes', note)
      notice('已记入' + entry.name + '的作者私注')
      if (alive) emit('done', '')
    })
  }
  return {
    jobs,
    world,
    preparing,
    ready,
    loading,
    passage,
    choose,
    kind,
    appearance,
    model,
    account,
    cards,
    choices,
    addFrame,
    selected,
    frame,
    instruction,
    before,
    after,
    submit,
    focus,
    job,
    picture,
    error,
    saving,
    valid,
    take,
    rewrite,
    annotate,
    connect,
    online,
    compared,
  }
}
