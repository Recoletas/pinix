<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { library } from '../../../services/writing/privateLibrary'
import { setPrivatePin } from '../../../services/writing/privateAtlas'
import Atlas from '../../world/public/Atlas.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ world: Object, memory: Object })
const emit = defineEmits(['open', 'saved', 'busy'])
const url = ref(''),
  error = ref(''),
  busy = ref(false)
const view = ref(),
  choosing = ref(false),
  editing = ref('')
const draft = shallowRef()
const atlas = computed(() => props.world.atlas)
const places = computed(() => props.world.entries.filter((e) => e.type === 'location'))
const original = computed(() => atlas.value.nodes.find((n) => n.entryId === editing.value))
const item = computed(() => places.value.find((e) => e.id === editing.value))
const archive = computed(() => {
  const pins = new Map(atlas.value.nodes.map((n) => [n.entryId, n]))
  if (editing.value) pins.set(editing.value, draft.value)
  const objects = places.value.map(({ id, name }) => ({
    id,
    name,
    kind: 'place',
    ...pins.get(id),
  }))
  return { objects }
})
watch(
  () => atlas.value.hash,
  async (hash, _, cleanup) => {
    let current = true
    cleanup(() => {
      current = false
      if (url.value) URL.revokeObjectURL(url.value)
      url.value = ''
    })
    try {
      const image = props.world.photos.find((p) => p.hash === hash)
      const blob = await library.readPhoto(image)
      if (current) url.value = URL.createObjectURL(blob)
    } catch (e) {
      if (current) error.value = e.message
    }
  },
  { immediate: true },
)

function edit(id) {
  choosing.value = false
  editing.value = id
  draft.value = original.value
  if (draft.value) view.value?.reveal(id)
}
function back() {
  if (busy.value) return true
  if (!choosing.value && !editing.value) return false
  choosing.value = false
  editing.value = ''
  return true
}
async function save(position) {
  if (busy.value) return
  busy.value = true
  emit('busy', true)
  error.value = ''
  try {
    await setPrivatePin(props.world, editing.value, position)
    const id = editing.value
    editing.value = ''
    emit('saved', id)
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
    emit('busy', false)
  }
}
defineExpose({ back })
</script>
<template>
  <section class="author-map">
    <p v-if="error" role="alert">{{ error }}</p>
    <Atlas
      v-if="url"
      ref="view"
      :archive="archive"
      :drawing="atlas.hash"
      :local-url="url"
      :focus="editing || memory.focus"
      :memory="memory"
      :marking="!!editing"
      @select="(id) => $emit('open', id)"
      @mark="draft = $event"
    >
      <template #tools>
        <button v-if="places.length && !editing" :aria-expanded="choosing" @click="choosing = !choosing">
          <InkIcon name="map-pin" />标记地点
        </button>
        <button v-else-if="editing" @click="back">取消</button>
      </template>
    </Atlas>
    <div v-if="item" class="row confirm">
      <span class="spacer">{{ draft === original ? '在图上轻点定位' : '已选位置' }} · {{ item.name }}</span>
      <button v-if="original && draft === original" :disabled="busy" @click="save()">移除标记</button>
      <button v-else :disabled="busy || !draft" @click="save(draft)">保存位置</button>
    </div>
    <nav v-if="choosing" aria-label="标记地点">
      <button v-for="o of archive.objects" :key="o.id" @click="edit(o.id)">
        {{ o.name }} <small>{{ Number.isFinite(o.x) ? '调整位置' : '未标注' }}</small>
      </button>
    </nav>
  </section>
</template>
<style scoped>
.author-map :deep(.surface) {
  border-radius: 7px;
}
.author-map button {
  font-size: 14px;
  min-height: 48px;
  padding: 0 8px;
}
.author-map nav {
  max-height: 32dvh;
  overflow: auto;
  overscroll-behavior: contain;
}
.author-map nav button,
.confirm {
  display: flex;
  justify-content: space-between;
  width: 100%;
  font-size: 15px;
  padding-inline: 0;
  border-top: 1px solid var(--hairline-soft);
}
.confirm button {
  flex: none;
  font-weight: 600;
}
</style>
