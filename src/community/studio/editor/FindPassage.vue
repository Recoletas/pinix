<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { ref, shallowRef, watch } from 'vue'
import '../world/worldLookup.css'
import { findInBook, readExcerpt } from '../../../services/writing/discussion'

const props = defineProps({
  chapter: { type: Object, required: true },
  seed: { type: String, default: '' },
  jump: Function,
  cite: Boolean,
})
const emit = defineEmits(['close', 'choose', 'replace'])
const query = ref(props.seed)
const limit = ref(25)
const results = shallowRef([])
const preview = shallowRef()
const error = ref('')
const loading = ref(false)
function back() {
  if (preview.value) preview.value = null
  else emit('close')
}
defineExpose({ back })
watch(query, () => {
  limit.value = 25
})
watch(
  [query, limit],
  ([value], _, cleanup) => {
    const term = value.trim()
    results.value = []
    error.value = ''
    loading.value = Boolean(term)
    if (!term) return
    const task = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const found = await findInBook(props.chapter, term, limit.value, props.cite, { signal: task.signal })
        if (!task.signal.aborted) results.value = found
      } catch (e) {
        if (!task.signal.aborted) error.value = e.message
      } finally {
        if (!task.signal.aborted) loading.value = false
      }
    }, 150)
    cleanup(() => {
      task.abort()
      clearTimeout(timer)
    })
  },
  { immediate: true },
)

async function open(hit, go = false) {
  try {
    error.value = ''
    const original = await readExcerpt(props.chapter.bookId, hit)
    if (go) await props.jump(original)
    else preview.value = original
  } catch (e) {
    error.value = e.message
  }
}
</script>
<template>
  <section class="find-passage">
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="preview">
      <div class="row passage-heading">
        <strong>{{ preview.passage.title }}</strong>
      </div>
      <div class="surrounding">
        <span>{{ preview.leading }}</span>
        <p>
          {{ preview.passage.quote.slice(0, preview.start)
          }}<mark>{{ preview.passage.quote.slice(preview.start, preview.end) }}</mark
          >{{ preview.passage.quote.slice(preview.end) }}
        </p>
        <span>{{ preview.trailing }}</span>
      </div>
      <button v-if="cite" class="action" @click="emit('choose', preview.passage)">
        引用这段 · {{ preview.passage.quote.length }} 字符
      </button>
      <button v-else class="action" @click="open(preview.match, true)">去原文<InkIcon name="arrow-up-right" /></button>
    </template>
    <template v-else>
      <div class="world-search">
        <label
          ><InkIcon name="magnifying-glass" /><input
            aria-label="搜索本书正文"
            type="search"
            v-model="query"
            maxlength="120"
            :placeholder="cite ? '查前文，含当前章节' : '搜索本书正文'"
        /></label>
      </div>
      <button v-if="!cite" class="link" @click="emit('replace', query)"><InkIcon name="swap" />在本章替换</button>
      <p v-if="!query.trim()" class="muted">
        {{ cite ? '输入关键词，选中要引用的原文。' : '输入人名、地名或一句原文，查找这本书在本机的章节。' }}
      </p>
      <p v-else-if="!loading && !results.length && !error" class="muted">
        {{ cite ? '到本章为止没有找到' : '本机章节中没有找到' }}「{{ query }}」。
      </p>
      <button
        class="found"
        v-for="r in results.slice(0, limit)"
        :key="r.chapterId + ':' + r.start"
        @click="open(r)"
      >
        <small>{{ r.title }}</small>
        <span
          >{{ r.excerpt.slice(0, r.excerptMatchStart)
          }}<mark>{{ r.excerpt.slice(r.excerptMatchStart, r.excerptMatchEnd) }}</mark
          >{{ r.excerpt.slice(r.excerptMatchEnd) }}</span
        >
      </button>
      <button v-if="results.length > limit" @click="limit += 25" class="link">更多结果</button>
    </template>
  </section>
</template>
<style scoped>
.find-passage {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
}
.world-search,
.passage-heading {
  position: sticky;
  top: 0;
  background: var(--surface-workbench);
  padding-bottom: 8px;
}
.found {
  width: 100%;
  display: flex;
  align-items: start;
  flex-direction: column;
  border-bottom: 1px solid var(--hairline-soft);
  padding: 12px 0;
  text-align: left;
  gap: 4px;
}
.found span,
.surrounding {
  white-space: pre-wrap;
  font: 16px/1.8 var(--font-body);
}
.surrounding {
  margin-block: 8px 18px;
}
.surrounding span {
  color: var(--text-secondary);
  font-size: 14px;
}
.surrounding p {
  margin: 8px 0;
}
.find-passage mark {
  background: var(--accent-light);
  color: var(--accent);
}
</style>
