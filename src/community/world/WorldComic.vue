<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { imageUrl } from '../shell/runtime/scope'
import ComicStrips from '../reading/public/ComicStrips.vue'
import Sheet from '../shell/ui/Sheet.vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ comic: Object, archive: Object, memory: Object, embedded: Boolean })
const emit = defineEmits(['origin', 'pick'])
const selected = ref('')
const page = ref()
const frames = computed(() =>
  props.comic.panels.map((p) => ({
    ...p,
    url: imageUrl(p.url),
    entries: props.archive.objects.filter((o) => p.links.includes(o.id)),
  })),
)
const frame = computed(() => frames.value.find((p) => p.id === selected.value))
function open(entry, id) {
  const visible = frames.value.filter((p) => !entry || p.links.includes(entry))
  selected.value = (visible.find((p) => p.id === (id || props.memory.frame)) || visible[0])?.id || ''
}
function reveal() {
  const target = page.value?.querySelector('.selected')
  const scroll = target?.closest('.scroll')
  if (scroll) scroll.scrollTop += target.getBoundingClientRect().top - scroll.getBoundingClientRect().top
}
function visit(item, panel) {
  props.memory.rememberFrame(panel.id)
  back()
  emit('pick', item, panel.id)
}
function sourceLine(id) {
  const panel = frames.value.find((p) => p.id === id)
  if (!panel) return
  props.memory.rememberFrame(id)
  if (!props.embedded) window.history.replaceState({ ...window.history.state, comicFrame: id }, '')
  back()
  emit('origin', props.comic.chapter, panel.paragraph)
}
onMounted(() => {
  const id = window.history.state?.comicFrame
  if (props.embedded || !id || id !== props.memory.frame) return
  window.history.replaceState({ ...window.history.state, comicFrame: null }, '')
  if (frames.value.some((p) => p.id === id)) open(null, id)
})
function back() {
  if (!selected.value) return false
  selected.value = ''
  return true
}
watch(() => props.comic, back)
defineExpose({ open, back })
</script>
<template>
  <Sheet :show="!!frame" :title="comic.title" expanded @opened="reveal" @close="back">
    <div ref="page">
      <ComicStrips :panels="frames" :selected="selected" @pick="sourceLine">
        <template #source="{ panel }">
          <span class="source">第 {{ panel.paragraph + 1 }} 段 <InkIcon name="arrow-right" /></span>
        </template>
        <template #references="{ panel }">
          <div class="frame-links">
            <button v-for="item in panel.entries" :key="item.id" @click="visit(item, panel)">
              <InkIcon
                :name="
                  item.kind === 'place'
                    ? 'map-pin'
                    : item.kind === 'person'
                      ? 'user'
                      : item.kind === 'event'
                        ? 'clock'
                        : 'book-open'
                "
              />
              {{ item.name }}
            </button>
          </div>
        </template>
      </ComicStrips>
      <small>{{ comic.author }} · {{ frames.length }} 格</small>
    </div>
  </Sheet>
</template>
<style scoped>
.frame-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 15px;
  margin: 6px 0 14px;
  border-bottom: 1px solid var(--hairline-soft);
}
.source,
.frame-links button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  font-size: 13px;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}
.frame-links button {
  min-height: 44px;
}
.source svg,
.frame-links svg {
  width: 15px;
  height: 15px;
}
.source {
  margin-left: auto;
  min-height: 25px;
  white-space: nowrap;
}
.source svg {
  margin: 0;
}
</style>
