<script setup>
import { computed, defineAsyncComponent, onScopeDispose, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { blankNote, library } from '../../../services/writing/privateLibrary'
import { locationFor } from '../public/locations'
import { notice } from '../../shell/runtime/navigation'

const ManuscriptTrial = defineAsyncComponent(() => import('../assistant/ManuscriptTrial.vue'))
const ChapterPictures = defineAsyncComponent(() => import('./ChapterPictures.vue'))
const props = defineProps({
  start: { type: String, required: true },
  chapter: Object,
  selection: { type: Object, default: () => ({ start: 0, end: 0 }) },
  matches: Function,
  apply: Function,
  applyTrial: Function,
  jump: Function,
  controller: Object,
  conversation: Object,
})
const router = useRouter()
const standalone = !props.chapter
const scratch = standalone ? blankNote() : null
const current = computed(() => props.chapter || scratch)
const trial = ref(),
  gallery = ref()
const sketch = shallowRef(props.start === 'draw' ? { kind: 'draw' } : null)
const chatStarted = ref(props.start === 'trial')
const assistant = computed(() => chatStarted.value && !sketch.value)
const incoming = shallowRef()
function askAbout(image) {
  incoming.value = { image }
  chatStarted.value = true
  sketch.value = null
}
const active = computed(() => (assistant.value ? trial.value : gallery.value))
const back = computed(() => active.value?.back)
const title = computed(() => active.value?.title || (assistant.value ? '写作助手' : '图文助手'))
defineExpose({
  title,
  back,
  chat: chatStarted,
  stretch: computed(() => gallery.value?.stretch),
  flush: () => gallery.value?.flush() ?? true,
})

let alive = true
onScopeDispose(() => {
  alive = false
})
function matchesTarget() {
  return alive && (standalone || props.matches())
}

// The library has no implicit "last manuscript". Only adoption creates a note.
async function keep({ content = '', photos = [], blob }) {
  const originals = blob ? new Map([[photos[0].hash, blob]]) : undefined
  const saved = await library.save(scratch, { content, photos, originals }).catch((e) => {
    if (!e.committed) throw e
    notice(e.message)
    return e.committed
  })
  if (alive) await router.push(locationFor(saved))
  return true
}
function useText(item) {
  return standalone ? keep({ content: item.text }) : props.applyTrial(item)
}
function usePhotos(change) {
  return standalone ? keep(change([])) : props.apply(change)
}
</script>
<template>
  <ManuscriptTrial
    v-if="chatStarted"
    :incoming="incoming"
    :controller="controller"
    :conversation="conversation"
    v-show="assistant"
    ref="trial"
    :chapter="current"
    :selection="selection"
    :matches="matchesTarget"
    :apply="useText"
    :jump="jump"
    :standalone="standalone"
    @sketch="sketch = $event"
  />
  <ChapterPictures
    v-if="!assistant"
    ref="gallery"
    :chapter="current"
    :selection="selection"
    :standalone="standalone"
    :initial="sketch"
    :from-chat="chatStarted"
    :apply="usePhotos"
    :jump="jump"
    :matches="matchesTarget"
    :apply-trial="useText"
    @return="sketch = null"
    @discuss="askAbout"
  />
</template>
