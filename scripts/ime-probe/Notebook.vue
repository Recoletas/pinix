<script setup>
import { ref, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { library, chapterKey } from '../../src/services/writing/privateLibrary'
import { getWritingDocumentMarkdown } from '../../src/services/writing/writingDocumentSchema'
import WritingNotebookEditor from '../../src/components/writing/WritingNotebookEditor.vue'
import { events } from './sample'

const { bookId, chapterId } = useRoute().params
const row = shallowRef(null),
  state = ref(''),
  editor = ref(null)
let saving = Promise.resolve(),
  composing = false,
  next,
  base,
  timer
onMounted(async () => {
  base = await library.read(chapterKey(bookId, chapterId))
  row.value = base
  window.addEventListener('pinix:pause', flush)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('pinix:pause', flush)
})
function ready(instance) {
  const cursor = base.cursor
  if (cursor) instance.chain().setTextSelection({ from: cursor.start, to: cursor.end }).scrollIntoView().run()
  state.value = '已存本机'
}
function flush() {
  clearTimeout(timer)
  if (composing || !editor.value?.editor) return saving
  const doc = next
  const { from, to } = editor.value.editor.state.selection
  if (!doc && base.cursor?.start === from && base.cursor?.end === to) return saving
  next = null
  saving = saving
    .then(async () => {
      // Keep the mounted editor's initial document stable when an older save completes.
      base = await library.save(base, {
        content: doc ? getWritingDocumentMarkdown(doc) : base.value.content,
        title: base.value.title,
        restore: doc,
        cursor: { start: from, end: to },
      })
      if (!next) state.value = '已存本机'
      events.push({
        t: Math.round(performance.now()),
        editor: bookId,
        chapter: chapterId,
        event: 'save',
        revision: base.value.revision,
      })
    })
    .catch((e) => {
      state.value = e.message
      next ||= doc
      return false
    })
  return saving
}
function edit(doc) {
  next = doc
  state.value = '保存中'
  clearTimeout(timer)
  if (!composing) timer = setTimeout(flush, 240)
}
function end() {
  composing = false
  if (next) edit(next)
}
onBeforeRouteLeave(flush)
onBeforeRouteUpdate(flush)
</script>
<template>
  <nav>
    <button @click="$router.replace('/notebook/rich/' + (chapterId === 'first' ? 'next' : 'first'))">
      切换章节
    </button>
    <strong>{{ row?.value.title }}</strong
    ><span class="spacer"></span><small>{{ state }}</small>
  </nav>
  <div class="probe-rich" @compositionstart.capture="composing = true" @compositionend="end">
    <WritingNotebookEditor
      v-if="row"
      ref="editor"
      :document="row.value.editorDocument"
      :model-value="row.value.content"
      :block-composer-enabled="false"
      @ready="ready"
      @update:document="edit"
    />
  </div>
</template>
<style>
.probe-rich {
  padding: 13px var(--gutter);
  font: 18px/1.85 var(--font-body);
}
.probe-rich .ProseMirror {
  outline: none;
  line-height: 1.85;
}
</style>
