<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, ref, shallowRef } from 'vue'
import Sheet from '../shell/ui/Sheet.vue'
import { notice } from '../shell/runtime/navigation'
import { sessionScope } from '../shell/runtime/scope'
import { library } from '../../services/writing/privateLibrary'
const emit = defineEmits(['changed'])
const file = ref(null),
  open = ref(false),
  busy = ref(false),
  error = ref('')
const selection = shallowRef(null),
  groups = shallowRef([]),
  checked = ref([]),
  single = ref(false)
const chosen = computed(() => groups.value.filter((g) => checked.value.includes(g.row.key)))
let archive

async function inspect(getData) {
  busy.value = true
  error.value = ''
  open.value = true
  single.value = false
  selection.value = null
  groups.value = []
  try {
    archive = await import('../../services/writing/privateArchive')
    const data = await getData(archive)
    groups.value = archive.importGroups(data, await library.list())
    checked.value = groups.value.filter((g) => !g.present).map((g) => g.row.key)
    selection.value = data
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

function pick(event) {
  const selected = event.target.files[0]
  event.target.value = ''
  if (selected) void inspect((m) => m.openManuscript(selected))
}

function clearSelection() {
  groups.value = []
  selection.value = null
}

async function accept() {
  busy.value = true
  error.value = ''
  try {
    const data = selection.value
    const items = single.value
      ? archive.importGroups({ rows: data.create(true, data.rows[0].value.title) }, [])
      : chosen.value
    const n = await archive.acceptImport(items, data.zip)
    open.value = false
    notice('已导入 ' + n + ' 项')
    emit('changed', items.some(({ row }) => row.kind === 'book') ? 'book' : 'note')
  } catch (e) {
    if (e.committed) {
      open.value = false
      emit('changed')
    }
    error.value = e.message
  } finally {
    busy.value = false
  }
}

defineExpose({
  file: () => file.value.click(),
  legacy: () => inspect((m) => m.onDeviceLegacy()),
  submission: (draft) => inspect((m) => m.fromSubmission(draft, sessionScope())),
})
</script>

<template>
  <input
    ref="file"
    hidden
    type="file"
    accept=".txt,.md,.markdown,.zip,text/plain,application/zip"
    aria-label="选择书稿或备份"
    @change="pick"
  />
  <Sheet title="导入本机" :show="open" @close="!busy && (open = false)" @closed="clearSelection">
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="busy" class="quiet">{{ selection ? '正在写入本机…' : '正在核对文件…' }}</p>
    <template v-if="selection">
      <p v-if="selection.warning" class="muted">{{ selection.warning }}</p>
      <details v-if="selection.skipped?.length">
        <summary>保留在旧包的媒体 · {{ selection.skipped.length }}</summary>
        <small v-for="(name, index) in selection.skipped" :key="index">{{ name }}</small>
      </details>
      <label
        class="import-row"
        v-for="{ row, chapters, comics, present, world, supplement } in groups"
        :key="row.key"
      >
        <InkIcon name="file-text" v-if="present" :size="20" />
        <input v-else v-model="checked" :value="row.key" type="checkbox" :disabled="busy" />
        <span
          >{{ row.value.title || (row.kind === 'note' ? '速记' : '未命名作品') }}
          <small v-if="supplement">只补入 {{ world.value.entries.length }} 条设定及见闻，保留本机正文</small>
          <small v-else
            >{{ row.kind === 'note' ? '速记' : !chapters.length ? '私人世界' : (single ? 1 : chapters.length) + ' 章' }} ·
            {{ chapters.concat(row).reduce((s, c) => s + c.photos.length, world?.photos.length || 0) }}
            张参考图
            {{ world ? ' · ' + world.value.entries.length + ' 条设定' : '' }}
            {{ comics.length ? ' · ' + comics.length + ' 页漫画' : '' }}
            {{ present ? ' · 本机已有，不覆盖' : '' }}</small
          >
        </span>
      </label>
      <label v-if="selection.detected && chosen.length" class="import-row">
        <input v-model="single" type="checkbox" :disabled="busy" />保留为一章
      </label>
      <details
        v-for="group in chosen.filter((g) => g.chapters.length)"
        :key="group.row.key"
        :open="!!selection.create"
      >
        <summary>{{ group.row.value.title }} · 目录</summary>
        <div v-if="single" class="chapter">
          正文<small>{{ selection.firstLine }}</small>
        </div>
        <template v-else>
          <div class="chapter" v-for="ch in group.chapters" :key="ch.key">
            {{ ch.value.title || '未命名章节' }}
            <small>{{ ch.value.content.slice(0, 52) }}</small>
          </div>
        </template>
      </details>
    </template>
    <template #footer>
      <button v-if="selection && chosen.length" class="action" :disabled="busy" @click="accept">
        确认导入
      </button>
    </template>
  </Sheet>
</template>
<style scoped>
.import-row {
  display: flex;
  gap: 12px;
  align-items: center;
  font-size: 16px;
  min-height: 56px;
  padding: 6px 0;
}
.import-row input {
  margin: 0;
}
summary {
  min-height: 44px;
  padding: 10px 0;
}
.chapter {
  padding: 9px 0;
  border-top: 1px solid var(--hairline-soft);
}
.chapter small {
  white-space: pre-wrap;
}
.action {
  flex: none;
  margin-top: 14px;
}
</style>
