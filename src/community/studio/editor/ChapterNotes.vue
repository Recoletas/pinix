<script setup>
import { recent } from '../../../services/writing/manuscriptIndex'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { blankNote, library } from '../../../services/writing/privateLibrary'
import { uniqueExcerpt } from '../../../services/writing/manuscriptText'
import { displayDate } from '../public/locations'
import { useChapterArt } from '../art/useChapterArt'
import FindEntry from './FindEntry.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ bookId: String, chapter: Object, jump: Function, insert: Function })
const references = computed(() => new Map(props.chapter.value.noteOrigins?.map((o) => [o.id, o])))
const cited = computed(() => references.value.get(preview.value?.id))
const match = computed(() => {
  const note = preview.value?.value
  if (!cited.value || cited.value.revision !== note?.revision || !note.content) return
  return uniqueExcerpt(props.chapter.value, note.content)
})
async function locate() {
  try {
    await props.jump({ chapter: props.chapter, match: match.value })
  } catch (e) {
    error.value = e.message
  }
}
const draft = ref(''),
  field = ref(),
  error = ref(''),
  busy = ref(false)
const notes = shallowRef([]),
  preview = shallowRef(),
  include = ref(false)
const { images, error: imageError } = useChapterArt(preview, 4)
const searching = ref(false)
const title = computed(() => (preview.value ? '速记原文' : searching.value ? '查找速记' : '速记'))
async function search() {
  if (await commit()) searching.value = true
}
let capture, saving
async function load() {
  try {
    const rows = await library.list()
    notes.value = rows
      .filter((h) => h.kind === 'note' && (!h.ideaBookId || h.ideaBookId === props.bookId))
      .sort((a, b) =>
        Number(references.value.has(b.id)) - Number(references.value.has(a.id)) ||
        Number(!!b.ideaBookId) - Number(!!a.ideaBookId) || recent(b) - recent(a),
      )
  } catch (e) {
    error.value = e.message
  }
}
async function store() {
  busy.value = true
  error.value = ''
  try {
    const content = draft.value
    const end = content.length
    capture ||= blankNote()
    await library.flush()
    await library.save(capture, { content, cursor: { start: end, end, scroll: 0 }, ideaBookId: props.bookId })
    capture = null
    draft.value = ''
    await load()
    return true
  } catch (e) {
    if (e.committed) capture = e.committed
    error.value = e.message
    return false
  } finally {
    busy.value = false
  }
}
function commit() {
  if (saving) return saving
  if (!draft.value.trim()) return true
  saving = store().finally(() => {
    saving = null
  })
  return saving
}
async function show(note) {
  if (!(await commit())) return
  busy.value = true
  error.value = ''
  try {
    preview.value = await library.read(note.key)
    include.value = false
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function back() {
  if (preview.value) preview.value = null
  else searching.value = false
  error.value = ''
}
async function file() {
  busy.value = true
  try {
    await library.fileNote(preview.value.value, props.bookId)
    back()
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function pause() {
  if (document.hidden) void commit()
}
onMounted(() => {
  field.value.focus({ preventScroll: true })
  void load()
  document.addEventListener('visibilitychange', pause)
  window.addEventListener('pinix:pause', commit)
  window.addEventListener('pagehide', commit)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', pause)
  window.removeEventListener('pinix:pause', commit)
  window.removeEventListener('pagehide', commit)
})
onBeforeRouteLeave(commit)
onBeforeRouteUpdate(commit)
defineExpose({ title, commit, back: computed(() => (preview.value || searching.value ? back : null)) })
</script>
<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <template v-if="preview">
    <button v-if="match" class="locate" @click="locate">
      在本章查看<InkIcon name="arrow-up-right" />
    </button>
    <small v-else-if="cited" class="muted">
      {{ cited.revision !== preview.value.revision ? '插入后速记有改动' : '本章原句已改动或有多处相同文字' }}
    </small>
    <p class="full-note">{{ preview.value.content }}</p>
    <div v-if="images.length" class="thumbnails">
      <img v-for="src in images" :key="src" :src="src" alt="速记参考图" />
    </div>
    <small v-if="imageError" role="alert">{{ imageError }}</small>
    <label v-if="preview.photos.length" class="row"
      >同时引用 {{ preview.photos.length }} 张参考图
      <input type="checkbox" v-model="include" />
    </label>
    <div class="commands">
      <button v-if="!preview.value.ideaBookId" :disabled="busy" @click="file">归档到本书</button>
      <button
        class="action"
        :disabled="busy || (!include && !preview.value.content)"
        @click="insert(preview, include)"
      >
        {{ match ? '再次插入' : '插入' }}
      </button>
    </div>
  </template>
  <FindEntry v-else-if="searching" focus :notes="notes" :book-id="bookId" @choose="show" />
  <template v-else>
    <form @submit.prevent="commit">
      <textarea
        v-model="draft"
        aria-label="记一句"
        placeholder="记一句…"
        rows="2"
        ref="field"
        :readonly="busy"
        spellcheck="false"
        autocorrect="off"
      />
      <button v-if="notes.length && !draft.trim()" type="button" aria-label="查找速记" :disabled="busy" @click="search">
        <InkIcon name="magnifying-glass" />
      </button>
      <button v-else type="submit" :disabled="busy || !draft.trim()">保存</button>
    </form>
    <div class="writing-item" v-for="item in notes" :key="item.key">
      <button class="pick" @click="show(item)" :disabled="busy">
        <span>{{ item.preview || '图片速记' }}</span>
        <small
          >{{ references.has(item.id) ? '本章引用' : item.ideaBookId ? '本书构思' : '未归档' }} · {{ displayDate(item) }}
          {{ item.images.length ? ' · ' + item.images.length + ' 张参考图' : '' }}</small
        >
      </button>
    </div>
  </template>
</template>
<style scoped>
form,
.commands,
.thumbnails {
  display: flex;
  gap: 12px;
  align-items: flex-end;
  margin: 12px 0 18px;
}
form textarea {
  flex: 1;
  min-width: 0;
  min-height: 76px;
  field-sizing: content;
  max-height: 26dvh;
  font: 17px/1.7 var(--font-body);
}
form button {
  font-weight: 560;
}
.commands {
  justify-content: flex-end;
}
.locate { padding: 0; gap: 5px; font-size: 14px; }
.locate svg { width: 16px; }
.commands .action {
  width: auto;
  min-width: 96px;
}
.thumbnails img {
  width: 20%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 4px;
}
.full-note {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: 18px/1.8 var(--font-body);
  margin: 10px 0 28px;
}
</style>
