<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { downloadJsonFile } from '../../src/utils/download'
import { events, report, seed } from './sample'
import { library, chapterKey } from '../../src/services/writing/privateLibrary'

const route = useRoute(),
  router = useRouter()
const result = ref(''),
  busy = ref(false)
const surface = ref(null)
let status = ''
const saves = new MutationObserver(async () => {
  const label = surface.value.querySelector('.saved')?.textContent
  if (label === status) return
  status = label
  if (label !== '已存本机') return
  const { bookId, chapterId } = route.params
  if (bookId !== 'plain') return
  const { value } = await library.read(chapterKey(bookId, chapterId))
  events.push({
    t: Math.round(performance.now()),
    editor: bookId,
    chapter: chapterId,
    event: 'save',
    revision: value.revision,
  })
})
onMounted(() => saves.observe(surface.value, { subtree: true, childList: true, characterData: true }))
onBeforeUnmount(() => saves.disconnect())
function log(e) {
  const el = e.target
  const selection = window.getSelection()
  events.push({
    t: Math.round(performance.now()),
    editor: route.params.bookId,
    chapter: route.params.chapterId,
    event: e.type,
    input: e.inputType,
    composing: e.isComposing,
    from: el.selectionStart ?? selection.anchorOffset,
    to: el.selectionEnd ?? selection.focusOffset,
    length: el.value?.length ?? el.textContent?.length,
  })
}
async function action(reset) {
  if (busy.value) return
  busy.value = true
  try {
    if (reset) {
      if (!confirm('重新生成两份输入样稿？')) return
      await seed(true)
      location.reload()
    } else {
      const data = await report()
      const file = await downloadJsonFile(data, 'Pinix-输入对照.json')
      if (file.error && !file.canceled) throw file.error
      result.value = file.canceled ? '' : events.length + ' 个事件'
    }
  } catch (e) {
    result.value = e.message
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="probe pinix">
    <nav>
      <button :aria-pressed="route.params.bookId === 'plain'" @click="router.replace('/writing/plain/first')">
        文本框
      </button>
      <button :aria-pressed="route.params.bookId === 'rich'" @click="router.replace('/notebook/rich/first')">
        Tiptap
      </button>
      <span class="spacer"></span>
      <button :disabled="busy" @click="action(false)">导出事件</button>
      <button :disabled="busy" @click="action(true)">重置</button>
    </nav>
    <small v-if="result">{{ result }}</small>
    <section
      class="probe-area"
      ref="surface"
      @beforeinput.capture="log"
      @input.capture="log"
      @compositionstart.capture="log"
      @compositionupdate.capture="log"
      @compositionend.capture="log"
      @select.capture="log"
    >
      <router-view v-slot="{ Component }"><component :is="Component" :key="route.path" /></router-view>
    </section>
  </section>
</template>
<style>
.probe.pinix {
  display: flex;
  flex: none;
  height: 100dvh;
  flex-direction: column;
}
.probe nav {
  display: flex;
  flex-shrink: 0;
  padding: 0 8px;
  align-items: center;
  border-bottom: 1px solid var(--border);
}
.probe nav button {
  font-size: 14px;
  padding-inline: 9px;
}
.probe button[aria-pressed='true'] {
  font-weight: bold;
  color: var(--accent);
}
.probe-area {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.probe-area .manuscript-page {
  position: absolute;
  height: auto !important;
}
</style>
