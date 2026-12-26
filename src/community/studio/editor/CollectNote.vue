<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import { library } from '../../../services/writing/privateLibrary'
import { newArchive, openArchive, saveCard } from '../../../services/writing/manuscriptWorld'
import WorldEntryForm from '../world/WorldEntryForm.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ note: Object, archive: Object })
const emit = defineEmits(['saved', 'back'])
const origin = shallowRef(),
  books = shallowRef([]),
  world = shallowRef(props.archive)
const error = ref(''),
  busy = ref(false),
  naming = ref(false),
  name = ref('')
const title = computed(() => (naming.value ? '新建世界' : world.value?.title || '收为设定'))
const collected = computed(() =>
  world.value?.entries.filter((e) => e.metadata?.pinixNote?.id === origin.value.id),
)
function back() {
  if (busy.value) return
  error.value = ''
  if (naming.value) naming.value = false
  else if (world.value && !props.archive) world.value = null
  else emit('back')
}
defineExpose({ back, title })
async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
onMounted(() =>
  run(async () => {
    origin.value = await library.read(props.note.key)
    if (!world.value)
      books.value = (await library.list())
        .filter((h) => h.kind === 'book')
        .sort(
          (a, b) =>
            Number(b.id === origin.value.value.ideaBookId) - Number(a.id === origin.value.value.ideaBookId),
        )
  }),
)
function choose(book) {
  run(async () => {
    world.value = book ? await openArchive(book.id) : newArchive(name.value)
    naming.value = false
  })
}
function save(data) {
  run(async () => {
    const id = await saveCard(world.value, data, origin.value)
    emit('saved', world.value.target.bookId, id)
  })
}
</script>
<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <template v-if="origin">
    <template v-if="world">
      <template v-if="collected.length">
        <small>已收为设定</small>
        <button
          v-for="item in collected"
          :key="item.id"
          class="row collected"
          @click="$emit('saved', world.target.bookId, item.id)"
        >
          <strong class="spacer">{{ item.name }}</strong
          ><InkIcon name="caret-right" />
        </button>
      </template>
      <WorldEntryForm v-else :world="world" :origin="origin" :busy="busy" @save="save" />
    </template>
    <form v-else-if="naming" class="stack" @submit.prevent="choose()">
      <input v-model="name" maxlength="120" aria-label="世界名称" placeholder="世界名称" />
      <button class="action" :disabled="!name.trim() || busy">下一步</button>
    </form>
    <div v-else class="writing-actions">
      <button :disabled="busy" @click="naming = true"><InkIcon name="plus" />新建世界</button>
      <button v-for="book in books" :key="book.id" :disabled="busy" @click="choose(book)">
        <InkIcon name="lock-key" />{{ book.title }}
      </button>
    </div>
  </template>
</template>
<style scoped>
.collected {
  width: 100%;
  text-align: left;
}
</style>
