<script setup>
import { ref, watchPostEffect } from 'vue'
import { measure } from '../editor/selectionBand'

const props = defineProps({ parts: Array, input: Object, selection: Object })
const layer = ref(null)
const before = ref('')
const after = ref('')

// Preserve the editor's exact hit targets, scroll height and IME. Only paint
// over a paragraph if the marked text still fits its original line boxes.
watchPostEffect((cleanup) => {
  const { input, selection, parts } = props
  if (!input || !layer.value) return
  const el = layer.value
  const text = input.value
  const start = selection.start && text.lastIndexOf('\n', selection.start - 1) + 1
  const next = text.indexOf('\n', selection.end)
  const end = next < 0 ? text.length : next
  const source = parts.filter(part => !part.added).map(part => part.value).join('')
  el.style.visibility = 'hidden'
  if (text.slice(selection.start, selection.end) !== source) return
  // Multi-paragraph revisions stay in the dock where paragraph gaps are real.
  if (input.textRange && parts.some(part => part.value.includes('\n'))) return
  el.classList.toggle('indented', /^[ \t\u3000]/u.test(text.slice(start)))
  before.value = text.slice(start, selection.start)
  after.value = text.slice(selection.end, end)
  let top
  function position() {
    el.style.top = top - input.scrollTop + 'px'
  }
  const layout = new ResizeObserver(() => {
    const lines = measure(input, { start, end })
    if (!lines.length) return
    top = lines[0].y
    const last = lines.at(-1)
    const sameHeight = Math.abs(last.y + last.height - top - el.offsetHeight) < 1
    el.style.visibility = sameHeight ? 'visible' : 'hidden'
    position()
  })
  layout.observe(input)
  layout.observe(el)
  input.addEventListener('scroll', position, { passive: true })
  cleanup(() => {
    layout.disconnect()
    input.removeEventListener('scroll', position)
  })
})
</script>

<template>
  <span ref="layer" :class="{ inline: input, chapter: input?.textRange }" :aria-hidden="input ? true : undefined"
    >{{ before }}<template v-for="(part, i) in parts" :key="i"
      ><del v-if="part.removed">{{ part.value }}</del
      ><ins v-else-if="part.added">{{ part.value }}</ins
      ><template v-else>{{ part.value }}</template></template
    >{{ after }}</span
  >
</template>

<style scoped>
.inline {
  visibility: hidden;
  pointer-events: none;
  user-select: none;
  position: absolute;
  inset-inline: var(--gutter);
  background: var(--surface-workbench);
  color: var(--text-primary);
  font: var(--writing-size) / var(--writing-leading) var(--font-body);
  line-break: strict;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  text-spacing-trim: trim-start;
  text-autospace: no-autospace;
}
.inline.chapter {
  letter-spacing: var(--tracking);
  text-spacing-trim: space-first;
}
.inline.chapter:not(.indented) {
  text-indent: calc(2em + 2 * var(--tracking));
}
del {
  color: var(--text-secondary);
  text-decoration: line-through;
}
ins {
  text-decoration: underline;
  text-underline-offset: 3px;
  background: var(--accent-light);
  font-weight: 540;
}
</style>
