<script setup>
import { computed, onBeforeUnmount } from 'vue'
import { Lexer } from 'marked'

const props = defineProps({
  text: { type: String, required: true },
  entities: { type: Array, default: () => [] },
  paragraph: { type: Number, default: null },
})
const emit = defineEmits(['inspect'])

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')

// Parse emphasis once across the whole sentence. Vue renders the resulting
// text and mention buttons. No manuscript string becomes HTML or a link.
const dictionary = computed(() => {
  const names = new Map()
  for (const entity of props.entities) {
    for (const term of [entity.name, ...(entity.aliases || [])]) {
      const name = term?.trim()
      if (name?.length >= 2 && !names.has(name)) names.set(name, entity)
    }
  }
  const terms = [...names.keys()].sort((a, b) => b.length - a.length)
  return terms.length ? { regex: new RegExp(terms.map(escapeRegExp).join('|'), 'gu'), names } : null
})

const segments = computed(() => {
  const parts = []
  const dict = dictionary.value
  function line(text, style) {
    let from = 0
    if (dict) {
      for (const { index, 0: word } of text.matchAll(dict.regex)) {
        if (index > from) parts.push({ text: text.slice(from, index), style })
        parts.push({ text: word, entity: dict.names.get(word), style })
        from = index + word.length
      }
    }
    if (from < text.length) parts.push({ text: text.slice(from), style })
  }
  function inline(tokens, style = '') {
    for (const token of tokens) {
      switch (token.type) {
        case 'strong':
        case 'em':
        case 'del':
          inline(token.tokens, style + ' md-' + token.type)
          break
        case 'codespan':
          parts.push({ text: token.text, style: style + ' md-code' })
          break
        case 'link':
          inline(token.tokens, style)
          break
        case 'image':
          line(token.text, style)
          break
        default:
          line(token.text ?? token.raw, style)
      }
    }
  }
  if (/[*_~`]/u.test(props.text)) inline(Lexer.lexInline(props.text))
  else line(props.text)
  return parts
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
      :class="seg.style"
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
    >
      {{ seg.text }}</button
    ><span v-else-if="seg.style" :class="seg.style">{{ seg.text }}</span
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
  transition:
    border-color var(--motion-fast, 140ms) ease,
    color var(--motion-fast, 140ms) ease;
}
.entity-mention:hover,
.entity-mention:focus-visible,
.entity-mention:active {
  color: var(--accent);
  border-bottom-color: var(--accent);
}
.md-strong {
  font-weight: 700;
}
.md-em {
  font-style: italic;
}
.md-del {
  text-decoration: line-through;
}
.md-code {
  font-family: var(--font-mono, monospace);
}
</style>
