<script setup>
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { temporary } from '../shell/runtime/scope'
import { devicePath, deviceShelf } from '../../services/reading/deviceBooks'
import { selection, inCatalogue, lastRead, follows } from '../reading/public/readingChannels'
import { matchesFandom } from '../../../community/fandoms.mjs'
import { directory } from './public/fandomDirectory'
import InkIcon from '../shell/ui/InkIcon.vue'
import BookCover from '../shell/ui/BookCover.vue'
import WorldEntry from './public/WorldEntry.vue'

const props = defineProps({
  index: Boolean,
  books: Array,
  selected: String,
  privateId: String,
  circle: String,
})
const emit = defineEmits(['choose', 'private', 'circle', 'switch'])
const mine = shallowRef([]),
  local = shallowRef([]),
  error = ref(''),
  naming = ref(false),
  busy = ref(false),
  name = ref('')
onMounted(async () => {
  if (temporary.value) return
  try {
    local.value = (await deviceShelf.list())
      .filter((b) => b.ranges?.length)
      .sort((a, b) => b.opened - a.opened)
    const { library } = await import('../../services/writing/privateLibrary')
    const heads = await library.list()
    const last = new Map()
    for (const row of heads) {
      if (row.kind !== 'chapter') continue
      last.set(row.bookId, Math.max(last.get(row.bookId) || 0, row.opened || Date.parse(row.updatedAt)))
    }
    mine.value = heads
      .filter((h) => h.kind === 'book')
      .map((h) => ({ ...h, recent: Math.max(last.get(h.id) || 0, Date.parse(h.updatedAt)) }))
      .sort((a, b) => b.recent - a.recent)
  } catch (e) {
    error.value = e.message
  }
})
async function create() {
  if (busy.value || !name.value.trim()) return
  busy.value = true
  try {
    const { library } = await import('../../services/writing/privateLibrary')
    const { newArchive } = await import('../../services/writing/manuscriptWorld')
    const { target } = newArchive(name.value)
    await library.editWorld(target, () => target.bookId)
    emit('private', target.bookId)
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function cancel() {
  naming.value = false
  name.value = ''
  return true
}
const field = ref()
function createWorld() {
  naming.value = true
  nextTick(() => {
    field.value?.focus()
    field.value?.scrollIntoView({ block: 'nearest' })
  })
}
defineExpose({ createWorld, back: computed(() => (naming.value ? cancel : null)) })
const query = ref('')
const term = computed(() => query.value.trim().toLowerCase())
const matches = (text) => text.toLowerCase().includes(term.value)
const lastBook = computed(() => {
  const book = local.value[0]
  const manuscript = mine.value[0]
  if (!book || (manuscript && manuscript.recent >= book.opened)) return manuscript
  return book
})
const own = computed(() => mine.value.filter((h) => matches(h.title)))
const reading = computed(() => local.value.filter((h) => matches(h.title)))
const circles = computed(() =>
  directory.value.filter(
    (c) =>
      c.works.length &&
      (term.value
        ? matchesFandom(c.name, term.value)
        : (!temporary.value && c.following) || c.name === props.circle),
  ),
)
const results = computed(() =>
  props.books.filter((w) => {
    if (term.value) return matches(w.title + w.author)
    return inCatalogue(w) || w.id === props.selected || (!temporary.value && (lastRead(w) || follows(w)))
  }),
)
</script>
<template>
  <div class="world-picker" :class="{ index }">
    <p v-if="error" role="alert">{{ error }}</p>
    <form v-if="naming" class="stack" @submit.prevent="create">
      <input ref="field" v-model="name" maxlength="120" placeholder="世界名称" aria-label="世界名称" />
      <div class="buttons">
        <button type="button" @click="cancel">取消</button>
        <button class="action" :disabled="busy || !name.trim()">创建私人世界</button>
      </div>
    </form>
    <template v-else>
      <template v-if="index">
        <div v-if="lastBook" class="recent">
          <button
            v-if="lastBook === mine[0]"
            class="recent-book"
            :aria-label="lastBook.title"
            aria-description="私稿"
            @click="$emit('private', lastBook.id)"
          >
            <InkIcon name="lock-key" /><strong>{{ lastBook.title }}</strong
            ><small>私稿</small>
          </button>
          <router-link
            v-else
            class="recent-book"
            :to="{ path: devicePath(lastBook.id), state: { bookWorld: true } }"
          >
            <InkIcon name="book-open" /><strong>{{ lastBook.title }}</strong
            ><small>本机</small>
          </router-link>
          <button class="all" aria-label="全部世界" @click="$emit('switch')">
            全部<InkIcon name="caret-right" />
          </button>
        </div>
        <WorldEntry v-for="(w, i) in results" :key="w.version" :book="w" directory :lead="i === 0" />
      </template>
      <template v-else>
        <label class="searchbox">
          <InkIcon name="magnifying-glass" /><input
            v-model="query"
            placeholder="搜索作品与同人主题"
            type="search"
          />
        </label>
        <button v-if="!temporary" class="new" @click="createWorld"><InkIcon name="plus" />新建世界</button>
        <h3 v-if="reading.length">本机书</h3>
        <router-link
          v-for="item in reading"
          :key="item.id"
          class="choice"
          :to="{ path: devicePath(item.id), state: { bookWorld: true } }"
        >
          <InkIcon name="book-open" /><strong class="spacer">{{ item.title }}</strong
          ><small>本机</small>
        </router-link>
        <h3 v-if="own.length">我的创作</h3>
        <button v-for="item in own" :key="item.id" class="choice" @click="$emit('private', item.id)">
          <InkIcon name="lock-key" /><strong class="spacer">{{ item.title }}</strong>
          <InkIcon v-if="privateId === item.id" name="check" />
        </button>

        <h3 v-if="results.length">公开作品</h3>
        <button v-for="w in results" :key="w.version" class="choice" @click="$emit('choose', w.id)">
          <BookCover compact :title="w.title" :source="w.thumbnail || w.cover || selection(w)?.image" />
          <span class="spacer">
            <strong>{{ w.title }}</strong>
            <small>{{ w.author }}</small>
          </span>
          <InkIcon v-if="w.id === selected" name="check" />
        </button>
        <h3 v-if="circles.length">同人主题</h3>
        <button v-for="c in circles" :key="c.name" class="choice" @click="$emit('circle', c.name)">
          <strong class="spacer">{{ c.name }}</strong>
          <InkIcon v-if="c.name === circle" name="check" />
        </button>
        <p v-if="query && !results.length && !circles.length && !own.length && !reading.length" class="muted">
          没有匹配的作品或主题。
        </p>
      </template>
    </template>
  </div>
</template>
<style scoped>
.buttons {
  display: flex;
  gap: 18px;
  justify-content: flex-end;
}
.buttons button.action {
  width: auto;
  padding-inline: 18px;
}
.index :is(form, [role='alert']) {
  padding: var(--gutter);
}
.new {
  gap: 6px;
  padding: 0;
  margin: 6px 0;
}
.recent,
.recent-book {
  display: flex;
  align-items: center;
  min-height: 48px;
  gap: 9px;
}
.recent {
  margin: 0 var(--gutter) 6px;
  border-top: 1px solid var(--hairline-soft);
}
.recent .recent-book {
  padding: 0;
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
}
.recent strong {
  font-weight: 550;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.recent small {
  flex: none;
}
.recent .all {
  font-size: 13px;
  color: var(--text-secondary);
  min-height: 48px;
  gap: 3px;
  padding: 0;
}
.recent svg {
  color: var(--text-secondary);
  width: 17px;
  height: 17px;
}
.recent .all svg {
  width: 13px;
}
.world-picker h3 {
  margin: 12px 0 7px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
}
.choice {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 48px;
  padding: 13px 0;
  border-top: 1px solid var(--hairline-soft);
  text-align: left;
  justify-content: flex-start;
}
.choice .jacket {
  width: 44px;
}
.choice strong {
  overflow-wrap: anywhere;
  font: 650 17px/1.55 var(--book-type);
}
.choice small {
  margin-top: 2px;
}
</style>
