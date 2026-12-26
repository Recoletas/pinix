<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import ConnectionChoice from './ConnectionChoice.vue'
import { roles } from '../../../../community/content.mjs'
const props = defineProps({ chapters: Array, urls: Object, choices: Array })
const form = defineModel({ required: true })
const schedule = computed(() => ({
  '': '发布即公开',
  ...Object.fromEntries(props.chapters.map((c) => [c.id, '读完 · ' + c.title])),
}))
const chapterLabels = computed(() => Object.fromEntries(props.chapters.map((c) => [c.id, c.title])))
const filter = ref('')
const visible = computed(() =>
  form.value.archive.filter((o) => !filter.value || o.name.includes(filter.value)),
)
const assigned = computed(() => form.value.archive.filter((o) => o.selected))
const points = computed(() => assigned.value.filter(o => o.kind === 'place' &&
  (form.value.map === form.value.originalMap ? Number.isFinite(o.x) :
    form.value.map === form.value.privateMap && o.pin)))
function neighbours(o) {
  const ids = new Set([...(o.links || []), ...(o.related || [])])
  return assigned.value.filter((other) => ids.has(other.id))
}
function remove(key) {
  form.value[key] = ''
  if (key === 'map') form.value.mapAt = ''
}
function missing(pic) {
  return pic.links
    .filter((id) => !assigned.value.some((o) => o.id === id))
    .map((id) => form.value.archive.find((o) => o.id === id)?.name || '缺失档案')
}
function useLayout(pic) {
  const index = form.value.images.findIndex((p) => p.placement === pic.placement)
  if (index < 0) form.value.images.push({ ...pic })
  else {
    const { at, reference } = form.value.images[index]
    form.value.images[index] = { ...pic, at, reference }
  }
}
function add(id) {
  form.value.images.push({
    id,
    chapter: props.chapters[0].id,
    placement: crypto.randomUUID(),
    at: '',
    links: [],
    caption: '',
    reference: false,
  })
}
</script>
<template>
  <details v-if="form.archive.length">
    <summary>
      公开档案 <small>{{ assigned.length ? assigned.length + ' 项' : '未选' }}</small>
    </summary>
    <input v-if="form.archive.length > 6" type="search" v-model="filter" placeholder="按名称查找档案" />
    <div v-for="o in visible" :key="o.id" class="block">
      <label class="pick"
        ><input type="checkbox" v-model="o.selected" />{{ o.name }}<small>{{ roles[o.kind] }}</small></label
      >
      <template v-if="o.selected">
        <textarea
          rows="2"
          placeholder="给读者看的简介"
          :aria-label="o.name + '的公开简介'"
          v-model="o.text"
        />
        <ConnectionChoice label="档案公开时间" v-model="o.at" :items="schedule" />
        <label class="pick" v-for="peer of neighbours(o)" :key="peer.id">
          <input type="checkbox" v-model="o.related" :value="peer.id" />
          公开与「{{ peer.name }}」的关联
        </label>
      </template>
    </div>
  </details>
  <details v-if="choices.length || form.cover || form.map || form.images.length">
    <summary>
      封面、插图与底图 <small>{{ Number(!!form.cover) + Number(!!form.map) + form.images.length }} 张</small>
    </summary>
    <div v-for="key in ['cover', 'map']" :key="key">
      <div v-if="form[key]" class="row">
        <img :src="urls[form[key]]" alt="" />
        <span>{{ key === 'cover' ? '公开封面' : '世界底图' }}</span>
        <button @click="remove(key)" aria-label="移除">
          <InkIcon name="x" />
        </button>
      </div>
      <ConnectionChoice
        v-if="key === 'map' && form.map"
        label="底图公开时间"
        v-model="form.mapAt"
        :items="schedule"
      />
    </div>
    <template v-if="form.map && points.length">
      <small>在底图上公开位置，跟随地点的公开时间</small>
      <label class="pick" v-for="o of points" :key="o.id">
        <input type="checkbox" v-model="o.showOn" :true-value="form.map" false-value="" />{{ o.name }}
      </label>
    </template>
    <div class="block" v-for="(pic, i) in form.images" :key="pic.placement">
      <div class="row">
        <img :src="urls[pic.id]" alt="" />
        <strong>{{ pic.after == null ? '章首插图' : '段后插图' }}</strong>
        <button @click="form.images.splice(i, 1)" :aria-label="'移除插图 ' + (i + 1)"><InkIcon name="x" /></button>
      </div>
      <small v-if="pic.anchor">{{ pic.anchor.quote }}</small>
      <ConnectionChoice v-else v-model="pic.chapter" label="插图章节" :items="chapterLabels" />
      <small v-if="pic.conceal"
        >需先解锁 · {{ pic.links.map((id) => form.archive.find((o) => o.id === id)?.name).join('、') }}</small
      >
      <input placeholder="公开图注" aria-label="公开图注" maxlength="300" v-model.trim="pic.caption" />
      <ConnectionChoice
        v-model="pic.at"
        label="插图公开时间"
        :items="pic.conceal ? { ...schedule, '': '跟随档案' } : schedule"
      />
      <label class="pick"><input type="checkbox" v-model="pic.reference" />允许读者用作试画参考</label>
    </div>
    <small v-if="choices.length">从本书的私密图片中挑选</small>
    <div v-for="{ id, placements, mapOnly } in choices" :key="id" class="local-art">
      <div class="row pick-art">
        <img :src="urls[id]" alt="" />
        <span v-if="mapOnly">私人地图</span>
        <button v-else :aria-pressed="form.cover === id" @click="form.cover = id">封面</button>
        <button v-if="!mapOnly" @click="add(id)" :disabled="!chapters.length">
          {{ placements.length ? '章首' : '插图' }}
        </button>
        <button :aria-pressed="form.map === id" @click="form.map = id">底图</button>
      </div>
      <template v-for="pic in placements" :key="pic.placement">
        <small v-if="!pic.anchor">{{ chapterLabels[pic.chapter] }} · 请回原稿核对插图原句</small>
        <small v-else-if="missing(pic).length"
          >按原位置配图需先选择公开档案 · {{ missing(pic).join('、') }}</small
        >
        <button
          v-else-if="!form.images.some((p) => p.placement === pic.placement && p.id === id)"
          class="place"
          @click="useLayout(pic)"
        >
          <small>{{ chapterLabels[pic.chapter] }} · 第 {{ pic.after + 1 }} 段后</small>
          <span>{{
            form.images.some((p) => p.placement === pic.placement) ? '更新为本机配图' : '按原位置配图'
          }}</span>
        </button>
      </template>
    </div>
  </details>
</template>
<style scoped>
.pick,
.block {
  display: flex;
  gap: 8px;
}
.block {
  flex-direction: column;
  padding-block: 8px;
}
.block + .block {
  border-top: 1px solid var(--hairline-soft);
}
.pick {
  align-items: center;
  min-height: 42px;
}
img {
  width: 65px;
  height: 62px;
  border-radius: 5px;
}
.pick-art {
  margin-top: 8px;
  gap: 4px;
}
.pick-art button[aria-pressed='true'] {
  color: var(--accent);
  font-weight: 600;
}
.place {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  gap: 12px;
  padding: 6px 0;
}
.place span {
  color: var(--accent);
  flex: none;
}
.place small {
  text-align: left;
}
.local-art {
  padding-bottom: 6px;
}
</style>
