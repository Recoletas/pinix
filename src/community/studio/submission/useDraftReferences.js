import { computed, watch, ref, shallowRef, onScopeDispose } from 'vue'
import { api } from '../../shell/runtime/session'
import { data } from '../../shell/runtime/scope'
import { fandomList } from '../../../../community/fandoms.mjs'
import { publicPolicy } from '../../../../community/content.mjs'

// The chapter picker stays at the source edition. Selecting a character narrows the
// visible material separately so that a historical draft never uses the current cast.
export function useDraftReferences(draft, ready, isOriginal) {
  const worlds = computed(() => data.value.feed.filter((w) => w.world === w.id))
  const context = shallowRef(null),
    errorContext = ref(''),
    timeline = shallowRef([])
  const origin = computed(() => draft.value.from)
  const isStory = computed(
    () => !isOriginal.value && !['recommendation', 'discussion'].includes(draft.value.kind),
  )
  const permitted = computed(() =>
    isOriginal.value
      ? Object.fromEntries(Object.keys(publicPolicy).map((k) => [k, true]))
      : context.value?.policy || publicPolicy,
  )
  const actor = computed(() => (draft.value.mode === 'viewpoint' ? draft.value.characters[0] || '' : ''))

  const available = shallowRef(null)
  const cast = computed(() => (available.value?.objects || []).filter((o) => o.kind === 'person'))
  const locations = computed(() => (available.value?.objects || []).filter((o) => o.kind !== 'person'))
  const scope = computed(() => {
    const f = origin.value
    if (!f || !ready.value) return null
    return {
      id: f.id,
      version: f.version,
      chapter: f.chapter,
      paragraph: f.paragraph,
      at: draft.value.at || '',
    }
  })
  let request = 0
  onScopeDispose(() => {
    request++
  })
  async function loadContext() {
    const run = ++request
    errorContext.value = ''
    context.value = null
    const filter = scope.value
    if (!filter) return
    try {
      const [all, limited] = await Promise.all([
        available.value || api('/context', filter),
        actor.value ? api('/context', { ...filter, actor: actor.value }) : null,
      ])
      if (request !== run) return
      available.value = all
      timeline.value = all.chapters
      context.value = limited || all
    } catch (e) {
      if (run === request) errorContext.value = e.message
    }
  }
  watch([scope, actor], ([next], [previous]) => {
    if (next !== previous) {
      available.value = null
      if (next?.version !== previous?.version) timeline.value = []
    }
    void loadContext()
  })
  function selectWorld(value) {
    const d = draft.value
    const inherited = origin.value?.id
      ? data.value.feed.find((item) => item.id === origin.value.id)?.fandoms || []
      : []
    const selected = (d.fandoms || []).filter((name) => !inherited.includes(name))
    d.world = value
    d.kind = value ? 'side_story' : 'world'
    d.mode = 'free'
    d.characters = []
    d.related = []
    d.at = ''
    d.diff = []
    d.recommend = ''
    d.allowAdoption = false
    d.policy = { ...publicPolicy }
    timeline.value = []
    d.map = ''
    d.mapAt = ''
    const w = worlds.value.find((w) => w.id === value)
    d.fandoms = fandomList([...(w?.fandoms || []), ...selected])
    if (w && !w.policy.fork) d.kind = 'discussion'
    d.from = w ? { id: w.id, version: w.version, paragraph: null, chapter: '' } : undefined
  }
  function toggle(id, person) {
    const field = person ? 'characters' : 'related'
    const items = draft.value[field]
    draft.value[field] = items.includes(id) ? items.filter((i) => i !== id) : [...items, id]
  }

  return {
    origin,
    worlds,
    actor,
    context,
    errorContext,
    loadContext,
    isStory,
    permitted,
    timeline,
    cast,
    locations,
    selectWorld,
    toggle,
  }
}
