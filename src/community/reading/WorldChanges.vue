<script setup>
import { locationOf } from '../../services/reading/readingAtlas'
import { computed, ref, watch } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'
const props = defineProps({ data: Object, term: String, batch: String, disabled: Boolean })
const emit = defineEmits(['pick', 'source', 'edit'])
const kinds = {
  identity: '身份',
  alias: '称呼',
  relation: '来往',
  event: '纪事',
  place: '地点',
  rule: '规则',
}
const expanded = ref(''),
  editing = ref(''),
  value = ref(''),
  group = ref(''),
  count = ref(1)
function relevant(c) {
  if (!props.term) return true
  const focus = props.data.names.get(props.term)
  return [c.subject, c.object, c.place, c.item, c.amount].some(
    (w) => w === props.term || (focus && props.data.names.get(w) === focus),
  )
}
const recent = (c) => props.batch && c.id.startsWith(props.batch + '/')
const entries = computed(() =>
  props.data.world.records
    .filter(relevant)
    .reverse()
    .sort((a, b) => Number(!!recent(b)) - Number(!!recent(a))),
)
const rows = computed(() => entries.value.filter((c) => !group.value || c.kind === group.value))
// A single collapsed card sits immediately above the graph.
defineExpose({ quoted: computed(() => count.value === 1 ? rows.value[0]?.sources[0].offset : undefined) })
const identity = computed(() => props.term && props.data.names.get(props.term)?.identity)
const filters = computed(() => Object.keys(kinds).filter((key) => entries.value.some((c) => c.kind === key)))
function toggle(id) {
  expanded.value = expanded.value === id ? '' : id
  editing.value = ''
}
function choose(key = '', limit) {
  group.value = key
  count.value = limit || (key ? 4 : 1)
  expanded.value = editing.value = ''
}
watch(
  () => [props.term, props.batch],
  () => choose(),
)
function edit(c, mode, content = '') {
  emit('edit', c.id, mode, content)
  editing.value = ''
}
function amend(c) {
  editing.value = c.id
  value.value = c.kind === 'identity' ? c.object : c.action
}
function ambiguous(c) {
  return [c.subject, c.object].some((name) => props.data.names.get(name)?.homonym)
}
function caption(c) {
  if (ambiguous(c)) return [kinds[c.kind], c.status === '明示' ? '' : c.status, '有重名，按原词查看'].filter(Boolean).join(' · ')
  if (c.kind === 'alias') return c.confirmed ? '已合并称呼' : '可能是同一人'
  return [
    transfer(c) ? c.action : kinds[c.kind],
    c.status !== '明示' ? c.status : '',
    c.origin === 'reader' ? '已更正' : c.confirmed ? '已确认' : '建议',
  ]
    .filter(Boolean)
    .join(' · ')
}
const chapter = (c) =>
  props.data.chapters.find((ch) => ch.start <= c.sources[0].offset && c.sources[0].offset < ch.end)?.title
const transfer = (c) => c.item && c.object && /^(?:交|递|送|转交|还|借|托付)给?$/u.test(c.action)
function display(c) {
  if (locationOf(c)) return c.subject + '在' + c.object + c.action
  if (c.kind === 'alias') return c.subject + ' / ' + c.object
  if (c.kind === 'identity') return c.subject + ' · ' + c.object
  const title = transfer(c) ? c.subject + ' → ' + c.object : c.subject + c.action + c.object
  return [title, c.item, c.place, c.amount].filter(Boolean).join(' · ')
}
</script>
<template>
  <section v-if="entries.length" aria-label="已读变化" class="deltas">
    <div class="deltas-head">
      <h3>{{ term ? '与此相关' : recent(entries[0]) ? '本次整理' : '已读变化' }}</h3>
      <button v-if="entries.length > 1" @click="count === 1 ? (count = 4) : choose()">
        {{ count === 1 ? '查看 ' + entries.length + ' 条' : '收起'
        }}<InkIcon :name="count === 1 ? 'caret-down' : 'caret-up'" />
      </button>
    </div>
    <div v-if="identity && entries[0] !== identity" class="identity">
      <button @click="emit('source', identity.sources[0])">
        {{ identity.confirmed ? '当前身份' : '身份建议' }} · {{ identity.object
        }}<InkIcon name="arrow-up-right" />
      </button>
    </div>
    <div v-if="count > 1 && filters.length > 1" class="filters">
      <button :aria-pressed="!group" @click="choose('', 4)">全部</button>
      <button v-for="key in filters" :key="key" :aria-pressed="group === key" @click="choose(key)">
        {{ kinds[key] }}
      </button>
    </div>
    <article v-for="c in rows.slice(0, count)" :key="c.id">
      <div class="info">
        <span>{{ caption(c) }}</span>
        <small>{{ chapter(c) }}</small>
      </div>
      <button class="summary" :aria-expanded="expanded === c.id" @click="toggle(c.id)">
        <strong>{{ display(c) }}</strong
        ><InkIcon :name="expanded === c.id ? 'caret-up' : 'caret-down'" />
      </button>
      <button
        v-for="(hit, i) in c.sources.slice(0, expanded === c.id ? undefined : 1)"
        :key="hit.offset"
        class="quote"
        :aria-label="'查看原句 ' + (i + 1)"
        @click="emit('source', hit)"
      >
        {{ hit.quote }} <InkIcon name="arrow-up-right" />
      </button>
      <template v-if="expanded === c.id">
        <div class="links">
          <button
            v-for="w in [...new Set([c.subject, c.object, c.item, c.place, c.amount])].filter(
              (w) => w && w !== term && data.names.get(w)?.count,
            )"
            :key="w"
            @click="emit('pick', w)"
          >
            {{ w }}<InkIcon name="caret-right" />
          </button>
        </div>
        <form v-if="editing === c.id" @submit.prevent="edit(c, 'amend', value)">
          <input
            v-model="value"
            maxlength="32"
            :aria-label="c.kind === 'identity' ? '更正身份' : '更正动作'"
            spellcheck="false"
          />
          <button type="button" @click="editing = ''">取消</button>
          <button :disabled="!value.trim() || disabled">保存</button>
        </form>
        <div v-else class="review">
          <template v-if="c.kind === 'alias' && !c.confirmed">
            <template v-if="c.status === '明示' && !ambiguous(c)">
              <button
                v-for="w in [c.subject, c.object]"
                :key="w"
                :disabled="disabled"
                @click="edit(c, 'merge', w)"
              >
                合并为{{ w }}
              </button>
            </template>
            <button :disabled="disabled" @click="edit(c, 'split')">分开</button>
          </template>
          <button v-else-if="!c.confirmed" :disabled="disabled" @click="edit(c, 'accept')">确认</button>
          <button v-if="c.confirmed" :disabled="disabled" @click="edit(c, 'reset')">
            {{ c.kind === 'alias' ? '撤销合并' : '撤销确认' }}
          </button>
          <button v-if="c.kind !== 'alias'" @click="amend(c)">
            更正{{ c.kind === 'identity' ? '身份' : '动作' }}
          </button>
          <button :disabled="disabled" @click="edit(c, 'hide')">隐藏</button>
        </div>
      </template>
    </article>
    <button v-if="count > 1 && rows.length > count" class="more" @click="count += 6">
      更早的记录<InkIcon name="caret-down" />
    </button>
  </section>
</template>
<style scoped>
.deltas {
  padding: 2px 0 10px;
  border-bottom: 1px solid var(--hairline-soft);
  overflow-wrap: anywhere;
}
.deltas-head,
.info,
.summary,
.review,
.links,
.filters,
form {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
h3 {
  font: 700 18px/1.45 var(--book-type);
  margin: 0;
}
button {
  padding: 0;
  gap: 4px;
  min-height: 44px;
  font-size: 14px;
}
svg {
  width: 15px;
  height: 15px;
  flex: none;
}
.deltas-head button,
.links,
.info,
.more,
.filters {
  font-size: 13px;
  color: var(--text-secondary);
}
.info {
  margin-top: 6px;
}
.info span {
  flex: none;
}
small {
  font-size: 12px;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}
article + article {
  border-top: 1px solid var(--hairline-soft);
  padding-top: 10px;
  margin-top: 12px;
}
.summary {
  width: 100%;
  text-align: left;
  font: 650 19px/1.5 var(--book-type);
  text-wrap: pretty;
  justify-content: space-between;
}
.quote {
  display: block;
  width: 100%;
  text-align: left;
  color: var(--text-secondary);
  font: 16px/1.8 var(--prose);
  padding: 4px 0 6px;
  border: 0;
}
.summary strong,
.review button {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.quote svg {
  display: inline-block;
  vertical-align: text-top;
}
.links,
.filters,
.review {
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 0 18px;
}
.links button,
.filters button {
  color: var(--text-secondary);
  font-size: 13px;
}
.filters button[aria-pressed='true'] {
  font-weight: 650;
  color: var(--text-primary);
}
.review button:first-child {
  font-weight: 650;
}
.review button:last-child {
  margin-left: auto;
  color: var(--text-secondary);
}
input {
  flex: 1;
  min-width: 0;
  font-size: 16px;
  padding: 6px 3px;
  background: transparent;
  color: inherit;
  border-bottom: 1px solid var(--text-secondary);
}
</style>
