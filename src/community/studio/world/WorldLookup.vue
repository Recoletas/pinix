<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { library } from '../../../services/writing/privateLibrary'
import {
  openWorld,
  types,
  jumpToSource,
  saveCard,
  setReference,
  saveScene,
  sceneTimes,
  affectedTimes,
} from '../../../services/writing/manuscriptWorld'
import { relatedEntries } from '../../../services/writing/worldPassages'
import { evidenceFor } from '../../../services/writing/worldEvidence'
import Pictures from '../editor/Pictures.vue'
import WorldEntryForm from './WorldEntryForm.vue'
import WorldCard from './WorldCard.vue'
import WorldRecord from './WorldRecord.vue'
import './worldLookup.css'

const props = defineProps({
  chapter: { type: Object, required: true },
  selection: { type: Object, required: true },
  jump: { type: Function, required: true },
})
const emit = defineEmits(['scene'])
const world = shallowRef(),
  current = shallowRef(),
  evidence = shallowRef(),
  claim = shallowRef()
const busy = ref(false),
  error = ref(''),
  page = ref('list'),
  search = ref(''),
  filter = ref(''),
  host = ref()
const form = ref({})
const seed = computed(() => (world.value.ctx.selected.length <= 40 ? world.value.ctx.selected : ''))
const suggestions = computed(() =>
  relatedEntries(world.value.entries, world.value.ctx, search.value).filter(
    ({ entry }) => !filter.value || entry.type === filter.value,
  ),
)
const matches = computed(() => suggestions.value.filter((result) => result.rank > 0))
const groups = computed(() => {
  if (search.value.trim() || !matches.value.length) return [{ label: '', items: suggestions.value }]
  return [
    { label: '当前段落与场景', items: matches.value },
    { label: '本书其他设定', items: suggestions.value.slice(matches.value.length) },
  ]
})
const title = computed(
  () =>
    ({
      list: '本书设定',
      card: current.value?.name,
      edit: current.value ? '编辑设定' : '新建设定',
      record: claim.value ? '记为见闻' : '补一句',
      scene: '当前场景',
      picture: current.value?.type === 'character' ? '造型参考' : '地点简图',
    })[page.value],
)
const back = computed(() =>
  page.value === 'list'
    ? undefined
    : () => {
        if (busy.value) return
        if (page.value === 'card') current.value = null
        page.value = current.value ? 'card' : 'list'
        error.value = ''
      },
)
defineExpose({ title, back })
watch(page, async () => {
  await nextTick()
  if (host.value) host.value.parentElement.scrollTop = 0
})
async function run(task) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
async function showCard(entry) {
  const info = await evidenceFor(world.value, [entry])
  current.value = entry
  evidence.value = info
  page.value = 'card'
}
async function reload(id) {
  world.value = await openWorld(props.chapter, props.selection)
  if (id) await showCard(world.value.entries.find((e) => e.id === id))
  else page.value = 'list'
}
onMounted(() => run(() => reload()))
function commit(save) {
  return run(async () => {
    const result = await save()
    if (page.value === 'scene') {
      emit('scene', result)
      await nextTick()
    }
    await reload(current.value?.id || (page.value === 'edit' ? result : null))
  })
}

function edit() {
  page.value = 'edit'
}
function save(data) {
  return commit(() => saveCard(world.value, data))
}
function record(item) {
  claim.value = item
  page.value = 'record'
}
const observations = shallowRef([])
const affected = computed(() => affectedTimes(world.value.ctx, observations.value, form.value))
async function scene() {
  observations.value = await sceneTimes(world.value)
  const { anchor, storyAt } = world.value.ctx
  form.value = {
    alignTimes: storyAt === null,
    split: false,
    storyAt: storyAt ?? '',
    presentCharacterIds: [...(anchor?.presentCharacterIds || [])],
    locationId: anchor?.locationId || '',
  }
  page.value = 'scene'
}
function reveal(anchor) {
  return run(async () => props.jump(await jumpToSource(world.value.target, anchor)))
}
async function retry() {
  await run(async () => {
    await library.flush()
    await reload(current.value?.id)
  })
}
</script>
<template>
  <section ref="host" class="world-lookup">
    <div v-if="error" class="writing-error">
      <span role="alert">{{ error }}</span
      ><button @click="retry">重新读取</button>
    </div>
    <template v-if="!world"><p v-if="busy" class="muted">正在读取本书设定…</p></template>
    <template v-else-if="page === 'list'">
      <div class="world-search">
        <label
          ><InkIcon name="magnifying-glass" /><input type="search" aria-label="查本书设定" v-model="search" placeholder="名称或别名"
        /></label>
        <button class="link" @click="edit"><InkIcon name="plus" />新建</button>
      </div>
      <nav class="world-tabs" aria-label="设定类型">
        <button :aria-pressed="!filter" @click="filter = ''">全部</button>
        <button v-for="(label, key) in types" :key="key" :aria-pressed="filter === key" @click="filter = key">
          {{ label }}
        </button>
      </nav>
      <button v-if="!search" class="world-scene" :disabled="busy" @click="run(scene)">
        <InkIcon name="clock" />本场<span
          >{{ world.ctx.anchor?.time.label || ''
          }}{{
            world.ctx.storyAt == null
              ? world.ctx.anchor?.time.label
                ? ''
                : '时间未定'
              : ' 时序 ' + world.ctx.storyAt
          }}</span
        >
        <span class="spacer"></span
        >{{
          world.ctx.anchor?.presentCharacterIds.length
            ? world.ctx.anchor.presentCharacterIds.length + ' 人在场'
            : '设置场景'
        }}<InkIcon name="caret-right" />
      </button>
      <template v-for="group in groups" :key="group.label">
        <small v-if="group.label && group.items.length" class="world-group">{{ group.label }}</small>
        <button
          v-for="{ entry, hit } in group.items"
          :key="entry.id"
          class="world-result"
          :disabled="busy"
          @click="run(() => showCard(entry))"
        >
          <span
            ><strong>{{ entry.name }}</strong
            ><small v-if="hit && hit !== entry.name">{{ hit }}</small>
            <small v-else-if="entry.content || entry.author_notes">{{
              entry.content || entry.author_notes
            }}</small></span
          >
          <small>{{ types[entry.type] || '设定' }}</small
          ><InkIcon name="caret-right" />
        </button>
      </template>
      <div class="world-empty" v-if="!suggestions.length">
        <p>{{ world.entries.length ? '没有匹配的设定' : '本书还没有设定' }}</p>
        <button class="link" @click="edit">
          <InkIcon name="plus" />{{
            search.trim() || seed
              ? '为「' + (search.trim() || seed) + '」建卡'
              : '新建' + (types[filter] || '第一张设定卡')
          }}
        </button>
      </div>
    </template>
    <WorldCard
      v-else-if="page === 'card'"
      :entry="current"
      :world="world"
      :evidence="evidence"
      @edit="edit"
      @record="record"
      @jump="reveal"
      @picture="page = 'picture'"
    />
    <WorldEntryForm v-else-if="page === 'edit'" :world="world" :current="current" :busy="busy"
      :type="filter || 'character'" :seed="search.trim() || seed" @save="save" />
    <WorldRecord
      v-else-if="page === 'record'"
      :entry="current"
      :world="world"
      :claim="claim"
      :busy="busy"
      @commit="commit"
    />
    <template v-else-if="page === 'picture'">
      <p class="muted">
        {{ chapter.photos.length ? '从本章参考图中选一张。' : '先在正文底栏点图片图标，添加本章参考图。' }}
      </p>
      <Pictures :photos="chapter.photos" v-slot="{ photo }">
        <button
          class="link"
          :disabled="busy || current.referenceHash === photo.hash"
          @click="commit(() => setReference(world, current, photo.hash))"
        >
          {{ current.referenceHash === photo.hash ? '已选用' : '选用' }}
        </button>
      </Pictures>
      <button
        v-if="current.referenceHash"
        class="link"
        :disabled="busy"
        @click="commit(() => setReference(world, current, ''))"
      >
        取消关联
      </button>
    </template>
    <form v-else-if="page === 'scene'" class="stack" @submit.prevent="commit(() => saveScene(world, form))">
      <label
        >故事时序<input
          v-model="form.storyAt"
          inputmode="numeric"
          placeholder="用数字标记先后，倒叙填较小的数"
      /></label>
      <div v-if="world.ctx.canSplit" class="world-choices">
        <label><input type="checkbox" v-model="form.split" />从本段另起一场</label>
      </div>
      <div v-if="affected.length" class="world-choices">
        <label
          ><input type="checkbox" v-model="form.alignTimes" />同时更新本场
          {{ affected.length }} 条见闻的时序</label
        >
      </div>
      <small
        >{{
          form.split ? '只从本段开始，前文不变。' : '同一场景的段落共用时序。'
        }}留空时按原文先后核对见闻。</small
      >
      <template v-for="type in ['location', 'character']" :key="type">
        <div v-if="world.entries.some((e) => e.type === type)">
          <h3>{{ type === 'location' ? '地点' : '在场人物' }}</h3>
          <div class="world-choices">
            <template v-for="e in world.entries.filter((e) => e.type === type)" :key="e.id">
              <button
                v-if="type === 'location'"
                type="button"
                :aria-pressed="e.id === form.locationId"
                @click="form.locationId = e.id === form.locationId ? '' : e.id"
              >
                {{ e.name }}
              </button>
              <label v-else
                ><input type="checkbox" v-model="form.presentCharacterIds" :value="e.id" />{{ e.name }}</label
              >
            </template>
          </div>
        </div>
      </template>
      <button class="action" :disabled="busy">保存场景</button>
    </form>
  </section>
</template>
