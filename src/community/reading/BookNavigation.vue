<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { chapterAt, percent } from '../../services/reading/deviceBooks'
const props = defineProps({
  mode: String,
  book: Object,
  text: Object,
  chapter: Object,
  query: String,
  segmented: Boolean,
})
const emit = defineEmits(['go', 'mark', 'query'])
const field = ref(),
  list = ref(),
  term = ref(props.query || '')
const matches = ref([]),
  more = ref(false),
  scanning = ref(false),
  issue = ref('')
const entries = computed(() => {
  if (props.mode === 'find') return matches.value
  if (props.mode === 'marks') return props.book.marks
  const chapters = props.text.chapters
  const all = chapters[0]?.offset > 0 ? [{ title: '开篇', offset: 0 }, ...chapters] : chapters
  return all.filter((c) => !term.value || c.title.includes(term.value.trim()))
})
let task, iterator
function reset() {
  task?.abort()
  matches.value = []
  issue.value = ''
  scanning.value = more.value = false
  emit('query', '')
}
async function search(next = false) {
  if (!next) {
    reset()
    if (!term.value.trim()) return
    emit('query', term.value)
    task = new AbortController()
    iterator = props.text.search(term.value.trim(), task.signal)
  }
  const current = task
  field.value?.blur()
  scanning.value = true
  try {
    const items = []
    for (let i = 0; i < 60; i++) {
      const { done, value } = await iterator.next()
      if (current.signal.aborted) return
      if (done) break
      items.push({ ...value, chapter: chapterAt(props.text.chapters, value.offset)?.title })
    }
    more.value = items.length === 60
    matches.value.push(...items)
  } catch (e) {
    if (!current.signal.aborted) issue.value = e.message
  } finally {
    if (task === current) scanning.value = false
  }
}
onMounted(async () => {
  if (props.mode === 'find') {
    if (term.value) void search()
    else field.value?.focus()
  } else {
    await nextTick()
    list.value?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' })
  }
})
onBeforeUnmount(() => task?.abort())
</script>
<template>
  <div class="book-navigation" ref="list">
    <form
      v-if="mode === 'find' || (mode === 'chapters' && text.chapters.length > 12)"
      class="row"
      @submit.prevent="mode === 'find' && search()"
    >
      <input
        ref="field"
        type="search"
        maxlength="160"
        :aria-label="mode === 'find' ? '查找正文' : '筛选章节'"
        :placeholder="mode === 'find' ? '查找这本书里的文字' : '筛选章节'"
        v-model="term"
        @input="mode === 'find' && reset()"
      />
      <button v-if="mode === 'find'" class="link" aria-label="搜索本书"><InkIcon name="magnifying-glass" /></button>
      <button v-else type="button" aria-label="清空筛选" @click="term = ''"><InkIcon name="x" /></button>
    </form>
    <p class="quiet" v-if="!entries.length">
      {{
        issue ||
        (scanning
          ? '正在查找…'
          : mode === 'marks'
            ? '点阅读页右上角的书签，记下现在的位置。'
            : mode === 'chapters' && !text.chapters.length
              ? '未识别出章节，已按原文连续显示。'
              : mode !== 'find' || query
                ? '没有匹配的内容'
                : '')
      }}
    </p>
    <div v-for="row of entries" :key="row.offset" class="row">
      <button
        class="entry"
        :aria-current="mode === 'chapters' && row.offset === (chapter?.offset || 0)"
        @click="emit('go', row.offset)"
      >
        <small v-if="!row.title"
          >{{ segmented && row.chapter ? row.chapter + ' · ' : ''
          }}{{ percent(row.offset, text.length) }}%</small
        >
        <span>{{ row.title || row.snippet || row.before || '书签' }}</span>
      </button>
      <button v-if="mode === 'marks'" class="quiet" aria-label="移除书签" @click="emit('mark', row)">
        <InkIcon name="bookmark" />
      </button>
    </div>
    <button v-if="more" class="link" :disabled="scanning" @click="search(true)">继续查找</button>
  </div>
</template>
<style scoped>
.book-navigation form {
  position: sticky;
  top: 0;
  padding-bottom: 10px;
  background: var(--surface-workbench);
}
.entry {
  flex: 1;
  padding: 12px 0;
  min-height: 48px;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  border-bottom: 1px solid var(--hairline-soft);
}
.entry[aria-current='true'] {
  color: var(--accent);
  font-weight: 600;
}
</style>
