<script setup>
import { computed, ref, watch } from 'vue'
import { imageUrl } from '../shell/runtime/scope'
import ComicStrips from '../reading/public/ComicStrips.vue'
import Sheet from '../shell/ui/Sheet.vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ comic: Object })
const emit = defineEmits(['origin'])
const selected = ref('')
const frames = computed(() => props.comic.panels.map((p) => ({ ...p, url: imageUrl(p.url) })))
const frame = computed(() => frames.value.find((p) => p.id === selected.value))
function open(entry) {
  selected.value = (frames.value.find((p) => p.links.includes(entry)) || frames.value[0])?.id || ''
}
function sourceLine(id) {
  const panel = frames.value.find((p) => p.id === id)
  selected.value = ''
  if (panel) emit('origin', props.comic.chapter, panel.paragraph)
}
function back() {
  if (!selected.value) return false
  selected.value = ''
  return true
}
watch(() => props.comic, back)
defineExpose({ open, back })
</script>
<template>
  <Sheet :show="!!frame" :title="comic.title" expanded @close="back">
    <ComicStrips :panels="frames" :selected="selected" @pick="sourceLine" />
    <div class="row comic-credit">
      <small class="spacer">{{ comic.author }} · {{ frames.length }} 格</small>
      <button v-if="frame" class="link" @click="sourceLine(frame.id)">
        第 {{ frame.paragraph + 1 }} 段 <InkIcon name="arrow-right" />
      </button>
    </div>
  </Sheet>
</template>
<style scoped>
.comic-credit {
  padding-top: 14px;
  margin-top: 18px;
  border-top: 1px solid var(--hairline-soft);
}
</style>
