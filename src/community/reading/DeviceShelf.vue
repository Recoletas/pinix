<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import {
  deviceShelf,
  devicePath,
  fileTitle,
  importDeviceBook,
  percent,
} from '../../services/reading/deviceBooks'
import { encodings, probeText, textSample } from '../../services/reading/textIndex'
import { notice } from '../shell/runtime/navigation'
import { caretOffset } from './useBookWindow'
import Sheet from '../shell/ui/Sheet.vue'

const emit = defineEmits(['items','unavailable'])
const router = useRouter()
const preview = ref(),
  progressLine = ref()
const picker = ref(),
  mode = ref(''),
  name = ref(''),
  target = shallowRef()
const encoding = ref('utf-8'),
  bytes = shallowRef(),
  progress = ref(0),
  issue = ref('')
const sample = computed(() => (bytes.value ? textSample(bytes.value, encoding.value) : ''))
let task, file
const title = computed(
  () =>
    ({
      import: '导入本机书籍',
      encoding: '确认文字编码',
      manage: '管理本机书籍',
      opening: name.value,
    })[mode.value],
)
async function load() {
  try {
    const list = await deviceShelf.list()
    emit(
      'items',
      list.map(({ id, title, generatedBy, position, length, opened, added, prefs, version }) => ({
        device: true,
        version,
        generatedBy,
        id,
        title,
        position,
        opened,
        added,
        to: devicePath(id),
        location: position
          ? [prefs.headings !== false && position.chapter, percent(position.offset, length) + '%']
              .filter(Boolean)
              .join(' · ')
          : '未读',
      })),
    )
  } catch (e) {
    emit('unavailable')
    notice('本机书架读取失败，' + e.message)
  }
}
function close() {
  task?.abort()
  task = null
  file = bytes.value = null
  issue.value = mode.value = ''
}
function manage(book) {
  target.value = book
  name.value = book.title
  mode.value = 'manage'
}
async function change(remove) {
  const { id, title } = target.value
  if (remove) {
    const ok = await showConfirmDialog({
      title: '移除《' + title + '》？',
      message: '从本机删除阅读副本、书签、进度和本书线索。原文件和已存的速记会保留。',
      confirmButtonText: '移除',
      cancelButtonText: '取消',
    }).then(
      () => true,
      () => false,
    )
    if (!ok) return
  }
  try {
    if (remove) await deviceShelf.remove(id)
    else await deviceShelf.change(id, { title: name.value.trim() }, target.value.version)
    close()
    await load()
  } catch (e) {
    issue.value = e.message
  }
}
async function choose(event) {
  const input = event.target
  const selected = input.files[0]
  input.value = ''
  if (!selected) return
  issue.value = ''
  if (!/\.(txt|md|markdown)$/i.test(selected.name)) {
    issue.value = '请选择 TXT 或 Markdown 文件。'
    return
  }
  file = selected
  name.value = fileTitle(file)
  try {
    const sample = new Uint8Array(await selected.slice(0, 65536).arrayBuffer())
    if (file !== selected) return
    bytes.value = sample
    const probe = probeText(sample, file.size)
    encoding.value = probe.encoding
    if (probe.confidence !== 'high' && file.size) mode.value = 'encoding'
    else await start()
  } catch (e) {
    if (file === selected) issue.value = e.message
  }
}
async function start() {
  if (task) return
  task = new AbortController()
  const { signal } = task
  progress.value = 0
  issue.value = ''
  mode.value = 'opening'
  try {
    const item = await importDeviceBook(file, encoding.value, {
      signal,
      progress(ratio) {
        if (!signal.aborted) progress.value = Math.round(ratio * 100)
      },
    })
    if (signal.aborted) return
    if (item.opened) notice('这本书已在书架，接着上次读。')
    // Long imports already show readable text. Carry its first visible line
    // across to the indexed view unless this is a book with saved progress.
    const offset =
      !item.opened &&
      preview.value &&
      caretOffset(preview.value, progressLine.value.getBoundingClientRect().bottom)
    const state = offset ? { readingJump: { id: item.id, offset, encoding: encoding.value } } : undefined
    close()
    await load()
    await router.push({ path: devicePath(item.id), state })
  } catch (e) {
    if (signal.aborted) return
    task = null
    issue.value = e.name === 'QuotaExceededError' ? '本机存储空间不足。' : e.message
    mode.value = 'encoding'
  }
}
function open() {
  mode.value = 'import'
}
defineExpose({ manage, open, load, choose:()=>picker.value.click() })
onMounted(load)
onBeforeUnmount(close)
</script>
<template>
  <input
    ref="picker"
    hidden
    type="file"
    aria-label="本机书籍文件"
    accept=".txt,.md,.markdown,text/plain,text/markdown"
    @change="choose"
  />
  <Sheet :show="!!mode" :title="title" :full="mode === 'opening'" @close="close">
    <div class="stack device-import">
      <p role="alert" v-if="issue">{{ issue }}</p>
      <template v-if="mode === 'import'">
        <button class="row listing" @click="picker.click()">
          <InkIcon name="file-text" /><span>从文件导入<small>TXT、Markdown · 按纯文本阅读</small></span>
        </button>
        <small>只保存在本机，切换账号仍可见。清除应用数据会一并清除，私稿备份不含书架。</small>
        <small>自己的稿件需要编辑时，去「写作」导入书稿。</small>
      </template>
      <form v-if="mode === 'manage'" class="stack" @submit.prevent="change(false)">
        <label>书名<input v-model="name" maxlength="180" aria-label="书名" /></label>
        <div class="row">
          <button class="quiet" type="button" @click="change(true)"><InkIcon name="trash" />移除</button>
          <span class="spacer" />
          <button class="action" :disabled="!name.trim()">保存</button>
        </div>
      </form>
      <template v-if="mode === 'encoding'">
        <div class="encoding-options">
          <button
            v-for="item in encodings"
            :key="item"
            :aria-pressed="encoding === item"
            @click="encoding = item"
          >
            {{ item.toUpperCase() }}
          </button>
        </div>
        <p class="sample short">{{ sample }}</p>
        <button class="action" @click="start">用此编码导入</button>
        <button class="quiet" @click="picker.click()">换一个文件</button>
      </template>
      <template v-if="mode === 'opening'">
        <div ref="progressLine" class="row import-progress">
          <small>正在整理目录 · {{ progress }}%</small><span class="spacer" /><button
            class="quiet"
            @click="close"
          >
            取消导入
          </button>
        </div>
        <article ref="preview" class="sample">{{ sample }}</article>
      </template>
    </div>
  </Sheet>
</template>
<style scoped>
.device-import .listing {
  justify-content: flex-start;
  gap: 14px;
  text-align: left;
}
.device-import small {
  line-height: 1.7;
}
.encoding-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 14px;
}
.import-progress {
  position: sticky;
  top: 0;
  background: var(--surface-workbench);
}
.sample {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: 18px/1.85 var(--font-body);
}
.short {
  max-height: 28dvh;
  overflow: auto;
}
</style>
