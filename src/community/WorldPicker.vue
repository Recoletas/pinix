<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import { lastRead, selection } from './readingChannels'
import { matchesFandom } from '../../community/fandoms.mjs'
import { directory } from './fandomDirectory'
import InkIcon from './InkIcon.vue'
import Cover from './Cover.vue'

const props = defineProps({ books: Array, selected: String, privateId: String, circle: String })
const emit = defineEmits(['choose', 'private', 'circle'])
const mine = shallowRef([]),
  error = ref(''),
  naming = ref(false),
  busy = ref(false),
  name = ref('')
onMounted(async () => {
  try {
    const { library } = await import('../services/writing/privateLibrary')
    mine.value = (await library.list()).filter((h) => h.kind === 'book')
  } catch (e) {
    error.value = e.message
  }
})
async function create() {
  if (busy.value || !name.value.trim()) return
  busy.value = true
  try {
    const { library } = await import('../services/writing/privateLibrary')
    const { newArchive } = await import('../services/writing/manuscriptWorld')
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
defineExpose({ back: computed(() => (naming.value ? cancel : null)) })
const query = ref('')
const term = computed(() => query.value.trim().toLowerCase())
const matches = (text) => text.toLowerCase().includes(term.value)
const own = computed(() => mine.value.filter((h) => matches(h.title)))
const circles = computed(() =>
  directory.value.filter(
    (c) =>
      c.works.length &&
      (term.value ? matchesFandom(c.name, term.value) : c.following || c.name === props.circle),
  ),
)
const recent = computed(() => props.books.filter((w) => lastRead(w) > 0))
const frequent = computed(() => !term.value && (recent.value.length || circles.value.length))
const results = computed(() =>
  frequent.value ? recent.value : props.books.filter((w) => matches(w.title + w.author)),
)
</script>
<template>
  <div class="world-picker">
    <p v-if="error" role="alert">{{ error }}</p>
    <form v-if="naming" class="stack" @submit.prevent="create">
      <input v-model="name" maxlength="120" placeholder="世界名称" aria-label="世界名称" />
      <div class="buttons">
        <button type="button" @click="cancel">取消</button>
        <button class="action" :disabled="busy || !name.trim()">创建私人世界</button>
      </div>
    </form>
    <template v-else>
      <label class="searchbox"
        ><InkIcon name="magnifying-glass" /><input v-model="query" placeholder="搜索作品与圈子" type="search"
      /></label>
      <div class="links">
        <button @click="naming = true"><InkIcon name="plus" />新建世界</button>
        <router-link to="/search?tab=同人圈">圈子<InkIcon name="caret-right" /></router-link>
        <router-link to="/search?tab=书库">书库<InkIcon name="caret-right" /></router-link>
      </div>
      <template v-if="own.length">
        <h2 v-if="frequent">我的</h2>
        <button v-for="item in own" :key="item.id" class="choice" @click="$emit('private', item.id)">
          <InkIcon name="lock-key" /><strong class="spacer">{{ item.title }}</strong>
          <InkIcon v-if="privateId === item.id" name="check" />
        </button>
      </template>
      <h2 v-if="frequent">常去</h2>
      <button v-for="c in circles" :key="c.name" class="choice" @click="$emit('circle', c.name)">
        <strong class="spacer">{{ c.name }}</strong
        ><small>圈子</small>
        <InkIcon v-if="c.name === circle" name="check" />
      </button>
      <button v-for="w in results" :key="w.version" class="choice" @click="$emit('choose', w.id)">
        <Cover :source="w.cover || selection(w)?.image" loading="lazy" />
        <span class="spacer"
          ><strong>{{ w.title }}</strong
          ><small>{{ w.author }}</small></span
        >
        <InkIcon v-if="w.id === selected" name="check" />
      </button>
      <p v-if="query && !results.length && !circles.length && !own.length" class="muted">
        没有匹配的作品或圈子。
      </p>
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
.world-picker h2 {
  margin: 20px 0 8px;
  font-size: 14px;
  color: var(--text-secondary);
}
.links,
.links a,
.choice {
  display: flex;
  align-items: center;
}
.links {
  gap: 24px;
  margin: 4px 0;
}
.links :is(a, button) {
  padding: 0;
  min-height: 44px;
  gap: 3px;
  font-size: 14px;
}
.links svg {
  width: 14px;
  height: 14px;
}
.choice {
  gap: 14px;
  width: 100%;
  min-height: 48px;
  padding: 13px 0;
  border-top: 1px solid var(--hairline-soft);
  text-align: left;
  justify-content: flex-start;
}
.choice img {
  width: 48px;
  height: 64px;
  object-fit: cover;
  border-radius: 3px;
}
.choice strong {
  overflow-wrap: anywhere;
  font: 650 17px/1.55 var(--book-type);
}
.choice small {
  margin-top: 2px;
}
</style>
