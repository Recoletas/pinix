<script setup>
import { computed, ref } from 'vue'
import { pictureIndex, placePicture } from '@pinax/core/contracts/communityPictures'
const picture = defineModel({ type: Object, required: true })
const props = defineProps({ lines: Array })
const expand = ref(false),
  term = ref('')
const active = computed(() => pictureIndex(props.lines, picture.value))
const candidates = computed(() => {
  const center =
    active.value === -1 ? Math.min(props.lines.length - 1, picture.value.after) : (active.value ?? 0)
  const all = props.lines.map((text, index) => ({ text, index }))
  if (expand.value) return term.value ? all.filter((c) => c.text.includes(term.value.trim())) : all
  return all.slice(Math.max(0, center - 1), center + 2)
})
function choose(index) {
  placePicture(picture.value, props.lines, index)
  expand.value = false
  term.value = ''
}
</script>
<template>
  <div class="layout">
    <p v-if="active === -1" role="alert">原句已改写或有重句，请重选位置或移除图片。</p>
    <blockquote v-if="active === -1 && picture.anchor">原句「{{ picture.anchor.quote }}」</blockquote>
    <div class="row">
      <small class="spacer">{{
        active === -1 ? '选择原句' : active == null ? '章首' : '插在此段之后'
      }}</small>
      <button v-if="active != null" @click="choose(null)">移至章首</button>
      <button v-if="lines.length > 3" @click="expand = !expand">{{ expand ? '收起' : '查找原句' }}</button>
    </div>
    <input v-if="expand" type="search" v-model="term" placeholder="输入原文关键词" />
    <div class="nearby">
      <button
        v-for="{ index, text } in candidates"
        :key="index"
        @click="choose(index)"
        :aria-pressed="active === index"
      >
        {{ text }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.layout {
  font-size: 14px;
}
.layout [role='alert'] {
  color: var(--danger, var(--text-primary));
  margin-bottom: 8px;
}
.nearby {
  max-height: 28vh;
  overflow: auto;
  overscroll-behavior: contain;
}
.nearby button,
blockquote {
  display: block;
  width: 100%;
  white-space: normal;
  font: 15px/1.7 var(--font-display);
  padding: 8px 12px;
  text-align: left;
  overflow-wrap: anywhere;
  color: var(--text-secondary);
  border-left: 2px solid transparent;
}
.nearby button[aria-pressed='true'] {
  color: var(--text-primary);
  border-color: var(--accent);
  background: var(--accent-light);
}
blockquote {
  margin: 0;
  border-color: var(--border);
}
</style>
