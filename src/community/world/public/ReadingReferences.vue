<script setup>
import { worldView } from './worldView'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, defineAsyncComponent, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { write } from '../../shell/runtime/actions'
import { options } from '../../shell/runtime/theme'
import { passageLink } from '../worldScene'
import { worldGraph } from '../../../services/community/worldGraph'
import Sheet from '../../shell/ui/Sheet.vue'

const WorldScene = defineAsyncComponent(() => import('../WorldScene.vue'))
const props = defineProps({ row: Object })
const emit = defineEmits(['jump'])
const router = useRouter()
const archive = computed(() => props.row.references)
const graph = computed(() => (options.pure ? undefined : worldGraph(archive.value)))
const scene = ref(),
  open = ref(false)
const initial = ref(''),
  sourceParagraph = ref(null)
const memory = shallowRef()
let jump
function show(id = '', detail = {}) {
  initial.value = id
  const entry = archive.value?.objects.find((o) => o.id === id)
  const here = props.row.id === archive.value?.id
  const read = props.row.chapters.find((c) => c.id === props.row.chapter)?.read
  sourceParagraph.value = here && !read ? (detail.paragraph ?? null) : null
  const map = entry && !options.pure && archive.value.map && Number.isFinite(entry.x)
  memory.value = { ...worldView(), tab: map ? '地图' : '此刻', place: map ? id : '', source: detail.paragraph }
  jump = null
  open.value = true
}
defineExpose({ show, open })
function back() {
  if (!scene.value?.back()) open.value = false
}
function origin(chapter, paragraph) {
  if (props.row.id === archive.value.id && props.row.chapter === chapter) {
    jump = paragraph ?? 0
    open.value = false
  } else router.push(passageLink(archive.value, chapter, paragraph))
}
function closed() {
  memory.value = null
  if (jump != null) emit('jump', jump)
  jump = null
}
function create(e, intent) {
  const item = props.row
  const root = archive.value.id
  const line = item.id === root && e.passages.find((p) => p.chapter === item.chapter)
  const paragraph = memory.value.source ?? line?.paragraph ?? null
  const image =
    paragraph != null &&
    item.media.find((p) => p.after === paragraph && p.links.includes(e.id) && p.reference)
  open.value = false
  write({
    world: root,
    ...(e.kind === 'person' ? { mode: 'viewpoint', characters: [e.id] } : { mode: 'free', related: [e.id] }),
    kind: intent === 'draw' ? 'illustration' : 'side_story',
    intent,
    at: item.id === root ? item.chapter : '',
    from: {
      id: item.id,
      version: item.version,
      chapter: paragraph != null ? item.chapter : '',
      paragraph,
      quote: paragraph != null ? item.paragraphs[paragraph] : '',
    },
    referencePlacement: image?.placement || '',
    scenePrompt: e.visual || '',
  })
}
</script>
<template>
  <div v-if="archive?.objects.length" class="clues">
    <Sheet
      :show="open"
      :title="archive.title"
      stretch
      expanded
      :go-back="back"
      @close="open = false"
      @closed="closed"
    >
      <template #heading>
        <router-link class="visit" :to="'/world/' + row.world" aria-label="进入作品世界"><InkIcon name="arrow-up-right" /></router-link>
      </template>
      <WorldScene
        v-if="memory"
        ref="scene"
        embedded
        :memory="memory"
        :initial="initial"
        :archive="archive"
        :graph="graph"
        :book="archive"
        :source-paragraph="sourceParagraph"
        @origin="origin"
      >
        <template #actions="{ entry }">
          <div v-if="row.policy?.fork && ['person', 'place'].includes(entry.kind)" class="entry-actions">
            <button @click="create(entry, 'write')">
              <InkIcon name="note-pencil" />{{ entry.kind === 'person' ? '以 TA 的视角创作' : '在此地写故事' }}
            </button>
            <button @click="create(entry, 'draw')">
              <InkIcon name="image" />{{ entry.kind === 'person' ? '画人物' : '为这里画一幅画' }}
            </button>
          </div>
        </template>
      </WorldScene>
    </Sheet>
  </div>
</template>
<style scoped>
.visit {
  min-width: 44px;
  min-height: 44px;
  display: grid;
  place-items: center;
}
.visit svg,
.entry-actions svg {
  width: 18px;
  height: 18px;
}
.entry-actions {
  display: flex;
  gap: 8px 16px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.entry-actions button {
  color: var(--text-secondary);
  padding: 0;
  font-size: 14px;
}
</style>
