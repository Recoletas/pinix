<script setup>
import { ref, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { Undo2, Redo2 } from 'lucide-vue-next'
import { closeHistory, undoNoScroll } from '@tiptap/pm/history'
import { usePreedit } from '../../src/community/studio/editor/usePreedit'
import { library, chapterKey } from '../../src/services/writing/privateLibrary'
import { getWritingDocumentMarkdown } from '../../src/services/writing/writingDocumentSchema'
import WritingNotebookEditor from '../../src/components/writing/WritingNotebookEditor.vue'
import { events } from './sample'

const { bookId, chapterId } = useRoute().params
const preedit = usePreedit()
const row = shallowRef(null),
  state = ref(''),
  editor = ref(null)
let saving = Promise.resolve(),
  composition,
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
async function ready(instance) {
  state.value = '已存本机'
  const cursor = base.cursor
  if (!cursor) return
  instance.commands.setTextSelection({ from: cursor.start, to: cursor.end })
  // An unfocused ProseMirror view won't scroll to its selection. Keep the keyboard closed.
  await document.fonts.ready
  if (instance.isDestroyed || instance.isFocused) return
  const surface = editor.value.getScrollElement()
  const bounds = surface.getBoundingClientRect()
  const caret = instance.view.coordsAtPos(instance.state.selection.head)
  if (caret.top < bounds.top || caret.bottom > bounds.bottom) {
    surface.scrollTop += caret.top - bounds.top - surface.clientHeight / 2
  }
}
function flush() {
  clearTimeout(timer)
  if (!editor.value?.editor) return saving
  const doc = next
  const { from, to } = (composition?.before ?? editor.value.editor.state).selection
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
      if (!next && !composition) state.value = '已存本机'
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
  if (composition) {
    composition.draft = doc
    return
  }
  next = doc
  state.value = '保存中'
  clearTimeout(timer)
  timer = setTimeout(flush, 240)
}
function start(event) {
  const { view } = editor.value.editor
  preedit.begin(event)
  composition = { before: view.state }
  view.dispatch(closeHistory(view.state.tr))
  state.value = '输入中'
}
function end(event) {
  const { view } = editor.value.editor
  const { before, draft } = composition
  const cancel = preedit.canceled(event)
  if (cancel && !view.state.doc.eq(before.doc)) undoNoScroll(view.state, view.dispatch)
  composition = null
  if (cancel && !view.state.doc.eq(before.doc)) {
    state.value = '未能撤回预编辑'
    return
  }
  if (draft && !cancel) edit(draft)
  else state.value = next ? '保存中' : '已存本机'
}
onBeforeRouteLeave(flush)
onBeforeRouteUpdate(flush)
</script>
<template>
  <nav>
    <button @click="$router.replace('/notebook/rich/' + (chapterId === 'first' ? 'next' : 'first'))">
      切换章节
    </button>
    <strong>{{ row?.value.title }}</strong>
    <span class="spacer"></span>
    <button aria-label="撤销" :disabled="!editor" @mousedown.prevent @click="editor.undo()"><Undo2 /></button>
    <button aria-label="重做" :disabled="!editor" @mousedown.prevent @click="editor.redo()"><Redo2 /></button>
    <small>{{ state }}</small>
  </nav>
  <div class="probe-rich" @compositionstart.capture="start" @compositionend="end">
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
  flex: 1;
  min-height: 0;
}
.probe-rich .writing-notebook-editor__surface {
  padding: 13px var(--gutter) 20px;
  overscroll-behavior: contain;
  scroll-padding-block: 1lh;
}
.probe-rich .writing-notebook-editor__surface .ProseMirror {
  font: 18px/1.85 var(--font-body);
  text-spacing-trim: trim-start;
  text-autospace: no-autospace;
}
.probe-rich .ProseMirror .writing-cjk-quote {
  font-family: inherit;
  font-variant-east-asian: normal;
}
.probe-rich .ProseMirror section[data-writing-unit] > p {
  padding-inline-start: 0;
}
</style>
