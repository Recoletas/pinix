<script setup>
import { options } from '../../shell/runtime/theme'
import { computed } from 'vue'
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

function inspect(entity) {
  if (window.getSelection()?.isCollapsed)
    emit('inspect', { id: entity.id, kind: entity.kind, paragraph: props.paragraph })
}
</script>
<template>
  <template v-for="(seg, idx) in segments" :key="idx"
    ><span
      v-if="seg.entity"
      role="button"
      tabindex="0"
      class="entity-mention"
      :class="[seg.style, { hinted: options.nameHints && seg.entity.kind === 'person' }]"
      :data-kind="seg.entity.kind"
      :aria-label="seg.entity.name"
      @click.stop="inspect(seg.entity)"
      @keydown.enter.stop.prevent="inspect(seg.entity)"
      @keydown.space.stop.prevent="inspect(seg.entity)"
      >{{ seg.text }}</span
    ><span v-else-if="seg.style" :class="seg.style">{{ seg.text }}</span
    ><template v-else>{{ seg.text }}</template></template
  >
</template>
<style scoped>
.entity-mention {
  display: inline;
  user-select: text;
  padding: 0;
  margin: 0;
  border: 0;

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
.entity-mention.hinted {
  text-decoration: underline dotted color-mix(in srgb, var(--text-muted) 45%, transparent);
  text-underline-offset: 0.18em;
}
@media (hover: hover) {
  .entity-mention:hover {
    color: var(--accent);
  }
}
.entity-mention:focus-visible,
.entity-mention:active {
  color: var(--accent);
  background: var(--accent-light);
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
