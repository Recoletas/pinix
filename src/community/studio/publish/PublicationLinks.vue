<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import { parts, ties, emptyConnections, tagNames } from '../../../../shared/publicConnections'
import ConnectionChoice from './ConnectionChoice.vue'

const props = defineProps({
  chapters: Array,
  objects: Array,
  fandoms: Array,
  preview: Boolean,
  tags: [String, Array],
})
const model = defineModel()
const schedule = defineModel('tagAt')
const labels = computed(() => tagNames(props.tags))
function reveal(tag, chapter) {
  const current = { ...schedule.value }
  if (chapter) current[tag] = chapter
  else delete current[tag]
  schedule.value = current
}
const links = computed(() => model.value || emptyConnections())
const total = computed(
  () => links.value.people.length + links.value.themes.length + links.value.relationships.length,
)
const options = computed(() => ({
  '': '发布即公开',
  ...Object.fromEntries(props.chapters.map((c) => [c.id, '读完 · ' + (c.title || '未命名')])),
}))
const circles = computed(() => ({
  '': '本作原创',
  ...Object.fromEntries((props.fandoms || []).map((x) => [x, x])),
}))
const candidates = computed(() =>
  (props.objects || []).filter(
    (o) => o.kind === 'person' && o.name && !links.value.people.some((p) => p.object === o.id),
  ),
)
const draft = ref(''),
  topic = ref('')
function add(type, item) {
  const target = model.value || emptyConnections()
  target[type].push(item)
  if (!model.value) model.value = target
}
function person(entry) {
  const name = entry?.name || draft.value.trim()
  if (!name) return
  add('people', {
    name,
    role: links.value.people.length ? 'support' : 'lead',
    object: entry?.id || '',
    fandom: props.fandoms?.length === 1 ? props.fandoms[0] : '',
    at: entry?.at || '',
  })
  if (!entry) draft.value = ''
}
function addTheme() {
  if (!topic.value.trim()) return
  add('themes', { name: topic.value.trim(), at: '' })
  topic.value = ''
}
function removePerson(i) {
  const all = links.value
  all.people.splice(i, 1)
  all.relationships = all.relationships.filter((r) => !r.participants.includes(i))
  for (const r of all.relationships) r.participants = r.participants.map((j) => (j > i ? j - 1 : j))
}
function pairName(link) {
  return link.participants.map((i) => links.value.people[i].name).join(link.directed ? ' → ' : ' 与 ')
}
</script>
<template>
  <section v-if="preview && (total || labels.some((t) => schedule?.[t]))" class="connections read-only">
    <h3>公开关联</h3>
    <p v-for="(p, i) in links.people" :key="'p' + i">
      {{ p.name }} · {{ parts[p.role] }} · {{ p.fandom || '本作原创' }} <small>{{ options[p.at] }}</small>
    </p>
    <p v-for="(r, i) in links.relationships" :key="'r' + i">
      {{ pairName(r) }} · {{ ties[r.type] }} <small>{{ options[r.at] }}，双方可见后显示</small>
    </p>
    <p v-for="(t, i) in links.themes" :key="'t' + i">
      主题 · {{ t.name }} <small>{{ options[t.at] }}</small>
    </p>
    <p v-for="tag in labels.filter((t) => schedule?.[t])" :key="tag">
      标签 · {{ tag }} <small>{{ options[schedule[tag]] }}</small>
    </p>
  </section>
  <details v-else-if="!preview" class="connections">
    <summary>
      人物、关系与主题 <small>{{ total ? '已选 ' + total + ' 项' : '可选' }}</small>
    </summary>
    <small>读者可以按关联找文。人物档案里的私密内容不会带入。</small>
    <div v-for="(p, i) in links.people" :key="'p' + i" class="entry">
      <div class="line">
        <input :aria-label="'人物名 ' + (i + 1)" v-model.trim="p.name" maxlength="60" />
        <button type="button" :aria-label="'移除' + p.name" @click="removePerson(i)"><InkIcon name="x" :size="16" /></button>
      </div>
      <div class="line">
        <ConnectionChoice
          v-if="fandoms?.length || p.fandom"
          v-model="p.fandom"
          label="所属圈子"
          :items="circles"
        />
        <ConnectionChoice label="出场分量" v-model="p.role" :items="parts" />
      </div>
      <ConnectionChoice label="人物公开时间" v-model="p.at" :items="options" />
    </div>
    <div class="picks" v-if="candidates.length">
      <button type="button" v-for="o in candidates" :key="o.id" @click="person(o)">
        <InkIcon name="plus" :size="14" /> {{ o.name }}
      </button>
    </div>
    <div class="line">
      <input
        v-model="draft"
        placeholder="添加人物"
        aria-label="添加人物"
        maxlength="60"
        @keydown.enter.prevent="person()"
      />
      <button type="button" aria-label="确认添加人物" :disabled="!draft.trim()" @click="person()">
        <InkIcon name="plus" :size="18" />
      </button>
    </div>
    <div v-for="(r, i) in links.relationships" :key="'r' + i" class="entry">
      <div class="line">
        <strong>{{ pairName(r) || '选择关系人物' }}</strong>
        <button type="button" aria-label="移除关系" @click="links.relationships.splice(i, 1)">
          <InkIcon name="x" :size="16" />
        </button>
      </div>
      <div v-if="links.people.length > 2 || r.participants.length < 2" class="picks">
        <label v-for="(p, n) in links.people" :key="n"
          ><input type="checkbox" v-model="r.participants" :value="n" /> {{ p.name }}</label
        >
      </div>
      <div class="line">
        <ConnectionChoice v-model="r.type" label="关系类型" :items="ties" />
        <label v-if="r.participants.length === 2 || r.directed"
          ><input type="checkbox" v-model="r.directed" /> 单向</label
        >
        <button type="button" v-if="r.directed" aria-label="反转方向" @click="r.participants.reverse()">
          <InkIcon name="arrows-left-right" :size="16" />
        </button>
      </div>
      <ConnectionChoice label="关系公开时间" v-model="r.at" :items="options" />
    </div>
    <button
      type="button"
      class="create"
      v-if="links.people.length > 1"
      @click="
        add('relationships', {
          type: 'friends',
          directed: false,
          participants: links.people.length === 2 ? [0, 1] : [],
          at: '',
        })
      "
    >
      <InkIcon name="plus" :size="16" />添加关系
    </button>
    <div class="line entry" v-for="(t, i) in links.themes" :key="'t' + i">
      <strong>{{ t.name }}</strong
      ><ConnectionChoice label="主题公开时间" v-model="t.at" :items="options" />
      <button type="button" :aria-label="'移除主题' + t.name" @click="links.themes.splice(i, 1)">
        <InkIcon name="x" :size="16" />
      </button>
    </div>
    <div class="line">
      <input
        v-model="topic"
        placeholder="添加主题"
        aria-label="添加主题"
        maxlength="60"
        @keydown.enter.prevent="addTheme"
      />
      <button type="button" aria-label="确认添加主题" :disabled="!topic.trim()" @click="addTheme">
        <InkIcon name="plus" :size="18" />
      </button>
    </div>
  </details>
  <details v-if="!preview && labels.length" class="connections">
    <summary>标签公开时间</summary>
    <small>涉及人物身份的标签也会等到相应档案公开。</small>
    <div class="line entry" v-for="tag in labels" :key="tag">
      <strong>{{ tag }}</strong>
      <ConnectionChoice
        :label="tag + '的公开时间'"
        :model-value="schedule?.[tag] || ''"
        :items="options"
        @update:model-value="reveal(tag, $event)"
      />
    </div>
  </details>
</template>
<style scoped>
.connections {
  display: block;
  min-width: 0;
  padding-block: 4px;
  color: var(--text-primary);
}
.connections summary {
  cursor: pointer;
  line-height: 2.8;
}
.connections small {
  color: var(--text-secondary);
  font-size: 0.9em;
  margin-inline-start: 6px;
}
.connections .entry {
  border-top: 1px solid var(--border);
  padding-block: 8px;
  font-size: 0.95em;
}
.connections .line,
.picks {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  min-width: 0;
}
.connections strong {
  flex: 1;
  overflow-wrap: anywhere;
}
.connections input:not([type]) {
  flex: 1;
  min-width: 0;
}
.connections .line button {
  margin-left: auto;
}
.connections label,
.connections button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 38px;
}
.connections .picks {
  flex-wrap: wrap;
}
.connections .create,
.picks button {
  color: var(--accent);
  font-size: 0.95em;
}
.read-only p {
  margin-block: 4px;
  overflow-wrap: anywhere;
}
</style>
