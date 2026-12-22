<script setup>
import { computed, onBeforeUnmount } from 'vue'
import DOMPurify from 'dompurify'
import { marked } from 'marked'

const props = defineProps({
  text: { type: String, required: true },
  entities: { type: Array, default: () => [] },
  paragraph: { type: Number, default: null },
})
const emit = defineEmits(['inspect'])

function formatInline(raw) {
  if (!/[*_~]/u.test(raw)) return ''
  const escaped = raw.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return DOMPurify.sanitize(marked.parseInline(escaped, { async: false }), {
    ALLOWED_TAGS: ['strong', 'em', 'del', 'code'],
    ALLOWED_ATTR: [],
  })
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')

// Reading keeps the manuscript text for anchors. Only inline emphasis and unlocked entity mentions are rendered.
const segments = computed(() => {
  const list = props.entities || []
  if (!list.length) return [{ text: props.text, html: formatInline(props.text) }]
  const termMap = new Map()
  for (const entity of list) {
    for (const term of [entity.name, ...(entity.aliases || [])]) {
      const cleaned = typeof term === 'string' ? term.trim() : ''
      if (cleaned.length >= 2 && !termMap.has(cleaned)) termMap.set(cleaned, entity)
    }
  }
  const terms = [...termMap.keys()].sort((a, b) => b.length - a.length)
  if (!terms.length) return [{ text: props.text, html: formatInline(props.text) }]
  const regex = new RegExp(terms.map(escapeRegExp).join('|'), 'gu')
  const parts = []
  let last = 0
  for (const match of props.text.matchAll(regex)) {
    const idx = match.index ?? 0
    if (idx > last) {
      const plain = props.text.slice(last, idx)
      parts.push({ text: plain, html: formatInline(plain) })
    }
    const word = match[0]
    parts.push({ text: word, entity: termMap.get(word) })
    last = idx + word.length
  }
  if (last < props.text.length) {
    const tail = props.text.slice(last)
    parts.push({ text: tail, html: formatInline(tail) })
  }
  return parts.length ? parts : [{ text: props.text, html: formatInline(props.text) }]
})

let holdTimer = null
let holdStartY = 0
let held = false

function clearHold() {
  clearTimeout(holdTimer)
  holdTimer = null
}

function pressStart(e, entity) {
  if (e.button !== 0) return
  clearHold()
  held = false
  holdStartY = e.clientY
  if (entity.kind === 'person') {
    holdTimer = setTimeout(() => {
      held = true
      emit('inspect', { id: entity.id, kind: entity.kind, mode: 'history', paragraph: props.paragraph })
    }, 360)
  }
}

function pressMove(e) {
  if (holdTimer && Math.abs(e.clientY - holdStartY) > 9) clearHold()
}

function tap(entity) {
  clearHold()
  if (held) {
    held = false
    return
  }
  emit('inspect', { id: entity.id, kind: entity.kind, mode: 'tap', paragraph: props.paragraph })
}

onBeforeUnmount(clearHold)
</script>
<template>
  <template v-for="(seg, idx) in segments" :key="idx"
    ><button
      v-if="seg.entity"
      type="button"
      class="entity-mention"
      :data-kind="seg.entity.kind"
      :aria-label="seg.entity.name"
      @pointerdown.stop="pressStart($event, seg.entity)"
      @pointermove.stop="pressMove"
      @pointercancel.stop="clearHold"
      @pointerup.stop="clearHold"
      @click.stop="tap(seg.entity)"
      @contextmenu.stop.prevent="
        emit('inspect', {
          id: seg.entity.id,
          kind: seg.entity.kind,
          mode: seg.entity.kind === 'person' ? 'history' : 'tap',
          paragraph,
        })
      "
    >{{ seg.text }}</button
    ><span v-else-if="seg.html" v-html="seg.html"></span
    ><template v-else>{{ seg.text }}</template></template
  >
</template>
<style scoped>
.entity-mention {
  display: inline;
  padding: 0;
  margin: 0;
  border: 0;
  border-bottom: 1px dotted color-mix(in srgb, var(--text-muted) 42%, transparent);
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: inherit;
  letter-spacing: inherit;
  text-indent: 0;
  vertical-align: baseline;
  cursor: pointer;
  min-height: 0;
  min-width: 0;
  transition: border-color var(--motion-fast, 140ms) ease, color var(--motion-fast, 140ms) ease;
}
.entity-mention:hover,
.entity-mention:focus-visible,
.entity-mention:active {
  color: var(--accent);
  border-bottom-color: var(--accent);
}
</style>
