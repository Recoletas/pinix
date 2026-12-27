<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { chapterLabel, displayDate } from '../public/locations'
import { findNotes } from '../../../services/writing/manuscriptIndex'
import { chapterPrefix, chapterTitleOrdinal } from '../../../services/writing/writingChapterLabels'

const props = defineProps({
  chapters: Array,
  notes: Array,
  bookId: String,
  bookTitles: Map,
  current: String,
  focus: Boolean,
})
defineEmits(['choose'])
const field = ref()
const query = ref('')
function clear() {
  query.value = ''
  field.value.focus()
}
const filter = ref('')
const busy = ref(false)
const error = ref('')
const found = shallowRef([])
const label = computed(() => (props.chapters ? '章号或章名' : '搜索速记全文'))
const subset = computed(() =>
  (props.notes || []).filter((item) => {
    if (filter.value === '本书') return item.ideaBookId === props.bookId
    if (filter.value === '未归档') return !item.ideaBookId
    if (filter.value === '有图') return item.images.length
    return true
  }),
)
const names = computed(() =>
  props.chapters?.map((item, i) => ({
    item,
    ...chapterLabel(item.title, i + 1),
    position: i + 1,
  })),
)
const term = computed(() => query.value.trim())
const filteredChapters = computed(() => {
  const word = term.value
  const nth = /^\d+$/.test(word) ? Number(word) : chapterTitleOrdinal(word)
  if (nth && (/^\d+$/.test(word) || word.match(chapterPrefix)?.[0] === word))
    return names.value.filter(
      (v) => (Number(v.ordinal) || chapterTitleOrdinal(v.item.title) || v.position) === nth,
    )
  return names.value.filter((v) => v.item.title.toLowerCase().includes(word.toLowerCase()))
})
const matches = computed(() =>
  props.chapters ? filteredChapters.value : term.value ? found.value : subset.value.map((item) => ({ item })),
)
watch([term, subset], ([value, notes], _, cleanup) => {
  if (props.chapters) return
  found.value = []
  error.value = ''
  busy.value = !!value
  if (!value) return
  const task = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const rows = await findNotes(notes, value, task.signal)
      if (!task.signal.aborted) found.value = rows
    } catch (e) {
      if (!task.signal.aborted) error.value = e.message
    } finally {
      if (!task.signal.aborted) busy.value = false
    }
  }, 150)
  cleanup(() => {
    task.abort()
    clearTimeout(timer)
  })
})
onMounted(() => {
  if (props.focus) field.value?.focus({ preventScroll: true })
})
</script>

<template>
  <div v-if="notes || focus || chapters.length > 6" class="entry-search">
    <div class="lookup">
      <InkIcon name="magnifying-glass" />
      <input
        ref="field"
        v-model="query"
        type="search"
        :placeholder="label"
        :aria-label="label"
        maxlength="120"
        autocomplete="off"
        enterkeyhint="search"
        @keydown.enter="!$event.isComposing && field.blur()"
      />
      <button v-if="query" aria-label="清空搜索" @click="clear">
        <InkIcon name="x" />
      </button>
    </div>
    <div v-if="notes" class="filters">
      <button
        v-for="name in [bookId && '本书', '未归档', '有图'].filter(Boolean)"
        :key="name"
        :aria-pressed="filter === name"
        @click="filter = filter === name ? '' : name"
      >
        {{ name }}
      </button>
    </div>
  </div>
  <small v-if="error" role="alert">{{ error }}</small>
  <small v-else-if="busy || !matches.length" class="none" role="status">{{
    busy ? '查找中…' : '没有找到' + (notes ? '速记' : '章节')
  }}</small>
  <div v-for="row in matches" :key="row.item.key" class="writing-item">
    <button
      class="pick"
      :aria-label="chapters ? row.item.title || row.name : undefined"
      :disabled="row.item.id === current"
      @click="$emit('choose', row.item, row.passage)"
    >
      <template v-if="notes">
        <span v-if="row.match"
          >{{ row.before }}<mark>{{ row.match }}</mark
          >{{ row.after }}</span
        >
        <span v-else>{{ row.item.preview || row.item.title || '图片速记' }}</span>
        <small
          >{{ displayDate(row.item) }} ·
          {{ row.item.ideaBookId ? bookTitles?.get(row.item.ideaBookId) || '本书构思' : '未归档'
          }}{{ row.item.images.length ? ' · 有图' : '' }}</small
        >
      </template>
      <span v-else
        ><i v-if="row.ordinal">{{ row.ordinal }}</i
        >{{ row.name }}</span
      >
    </button>
    <small v-if="chapters">{{ row.item.count.toLocaleString() }} 字</small>
  </div>
</template>

<style scoped>
.entry-search {
  position: sticky;
  z-index: 1;
  top: 0;
  padding: 4px 0 12px;
  background: var(--surface-workbench);
}
.lookup,
.filters {
  display: flex;
  align-items: center;
}
.lookup {
  gap: 10px;
  padding-left: 12px;
  min-height: 44px;
  color: var(--text-secondary);
  border-radius: 12px;
  background: var(--paper-fold);
}
.lookup input {
  flex: 1;
  min-width: 0;
  background: none;
  border: 0;
  padding: 0;
  outline: 0;
  color: var(--text-primary);
  font-size: 16px;
}
.lookup:focus-within {
  box-shadow: inset 0 0 0 1px var(--hairline-soft);
}
.lookup input::-webkit-search-cancel-button {
  display: none;
}
.lookup button svg {
  width: 16px;
}
.filters {
  gap: 16px;
  margin: 4px 0 -10px;
}
.filters button {
  padding: 0;
  color: var(--text-secondary);
  font-size: 14px;
}
.filters button[aria-pressed='true'] {
  font-weight: 650;
  color: var(--text-primary);
}
mark {
  background: var(--accent-light);
  color: inherit;
  font-weight: 650;
}
.pick i {
  color: var(--text-secondary);
  margin-right: 12px;
  font: 16px var(--book-type);
}
.none {
  text-align: center;
  padding-block: 36px;
}
</style>
