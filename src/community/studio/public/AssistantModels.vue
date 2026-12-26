<script setup>
import { computed, ref, onMounted, reactive, watch, defineAsyncComponent } from 'vue'
import { preview, sessionScope } from '../../shell/runtime/scope'
import { modelLabel, modelTasks } from './useWritingModels'
import { useTrialSession } from './useTrialSession'
import InkIcon from '../../shell/ui/InkIcon.vue'

const ProviderEditor = defineAsyncComponent(() => import('../assistant/ProviderEditor.vue'))
const props = defineProps({ session: Object, picture: Boolean })
const emit = defineEmits(['close', 'detach'])
const session = props.session || reactive(useTrialSession())
onMounted(() => {
  if (!session.models.catalog && !session.models.privateOnly && navigator.onLine)
    void session.prepare(false, undefined, true)
})
const models = session.models
const settings = ref(!props.session)
const edit = ref(null)
const filter = ref('')
const target = ref(null)
const expanded = ref(false)
const focused = ref('')
const notice = ref('')
const slot = computed(() => target.value ?? models.slot)
const label = computed(() => modelTasks[slot.value] || '默认模型')
const connections = computed(() =>
  models.providers.map((p) => ({
    ...p,
    host: new URL(p.baseUrl).hostname,
    count: p.models.filter((m) => m.favorite).length,
  })),
)
function taskTitle(id) {
  const item = models.current(id)
  if (!item && models.preference(id)) return '请重新选择'
  if (id && !models.tasks[id]) {
    if (id === 'world') return '未指定'
    if (id === 'vision') return '随对话'
    if (id === 'reading' && !item) return '未指定'
    return '随默认'
  }
  return modelLabel(item) || '选择模型'
}

const service = ref(false)
const active = computed(() => {
  const item = models.current(slot.value)
  if (slot.value === 'vision' && item && !item.personal) return models.vision
  return item
})
const entries = computed(() => {
  const chosen = active.value
  const items = target.value === null ? models.visible : models.options(slot.value)
  return chosen &&
    (slot.value !== 'vision' || chosen.vision || !chosen.personal) &&
    !items.some((m) => m.id === chosen.id)
    ? [chosen, ...items]
    : items
})
const groups = computed(() => {
  const match = filter.value.trim().toLowerCase()
  const options = entries.value.filter((m) =>
    [m.name, m.model, m.provider].join(' ').toLowerCase().includes(match),
  )
  return [
    { title: '我的 API', items: options.filter((m) => m.personal) },
    { title: '服务提供', items: options.filter((m) => !m.personal) },
  ].filter((group) => group.items.length)
})
function description(item) {
  if (item.personal)
    return [item.provider, item.name && item.name !== item.model && item.model, item.vision && '支持看图']
      .filter(Boolean)
      .join(' · ')
  return [
    item.local && '本地服务',
    item.id === 'vision' && '支持看图',
    item.byok && !item.free ? '需个人密钥' : item.remaining != null && '今日剩余 ' + item.remaining + ' 次',
  ]
    .filter(Boolean)
    .join(' · ')
}
function pick(item) {
  notice.value = ''
  if (!session.selectModel(item, slot.value)) return
  if (target.value !== null) back()
  else emit('close')
}
function manage() {
  settings.value = true
  filter.value = ''
  notice.value = ''
}
function configure(provider, model) {
  notice.value = ''
  focused.value = model?.id
  edit.value = provider
}
function back() {
  if (edit.value) edit.value = null
  else if (service.value) service.value = false
  else if (target.value !== null) target.value = null
  else settings.value = false
  filter.value = ''
  notice.value = ''
}
function saved(item, remember) {
  edit.value = null
  if (item) pick(item)
  else notice.value = remember ? '已在此浏览器保存' : '已保存连接'
}
watch(sessionScope, () => {
  edit.value = target.value = null
  notice.value = filter.value = ''
  service.value = false
})
defineExpose({
  configure,
  back: computed(() =>
    edit.value || service.value || target.value !== null || (settings.value && props.session)
      ? back
      : undefined,
  ),
  title: computed(() =>
    edit.value
      ? edit.value.id
        ? '编辑 API'
        : '自定义 API'
      : service.value
        ? '常用模型'
        : target.value !== null
          ? label.value
          : settings.value
            ? '助手模型'
            : props.picture
              ? '看图模型'
              : '选择模型',
  ),
})
</script>
<template>
  <div class="assistant-models" :class="{ editing: edit }">
    <ProviderEditor
      v-if="edit"
      :models="models"
      :provider="edit"
      :focus="focused"
      :task="slot"
      @saved="saved"
      @removed="back"
    />
    <template v-else>
      <p v-if="session.error && !props.session" role="alert">{{ session.error }}</p>
      <small v-if="notice" role="status">{{ notice }}</small>
      <template v-if="service">
        <p class="muted">选择要在助手里显示的模型。</p>
        <label v-for="item in models.service" :key="item.id" class="model-line">
          <span
            >{{ modelLabel(item)
            }}<small v-if="item.model !== modelLabel(item)">{{ item.model }}</small></span
          >
          <input
            type="checkbox"
            :checked="models.visible.includes(item)"
            @change="models.toggle(item.id, $event.target.checked)"
          />
        </label>
        <p v-if="models.menuError" role="alert">{{ models.menuError }}</p>
      </template>
      <template v-else-if="settings && target === null">
        <section class="model-tasks" v-if="models.personal && !models.privateOnly">
          <button @click="target = ''">
            默认模型<small>{{ taskTitle('') }}</small
            ><InkIcon name="caret-right" />
          </button>
          <button :aria-expanded="expanded" @click="expanded = !expanded">
            分任务设置<InkIcon :name="expanded ? 'caret-up' : 'caret-down'" />
          </button>
          <div v-if="expanded" class="assignments">
            <button v-for="(title, id) in modelTasks" :key="id" @click="target = id">
              {{ title }}<small>{{ taskTitle(id) }}</small
              ><InkIcon name="caret-right" />
            </button>
            <div class="media" v-if="models.catalog?.drawing">
              生图<small>社区 · {{ modelLabel(models.catalog.drawing) }}</small>
            </div>
          </div>
        </section>
        <section v-if="models.personal">
          <div class="model-actions">
            <h3>我的 API</h3>
            <button type="button" @click="configure({})"><InkIcon name="plus" />自定义 API</button>
          </div>
          <button
            v-for="p in connections"
            :aria-label="'编辑 ' + (p.name || p.host)"
            :key="p.id"
            class="connection"
            @click="configure(p)"
          >
            <span
              >{{ p.name || p.host }}<small v-if="p.name">{{ p.host }}</small></span
            >
            <small>常用 {{ p.count }} / {{ p.models.length }}</small>
            <InkIcon name="caret-right" />
          </button>
        </section>
        <template v-if="!models.privateOnly">
          <div class="model-actions">
            <h3>社区服务</h3>
            <button
              v-if="!preview"
              type="button"
              :disabled="session.preparing"
              @click="session.prepare(false, undefined, true)"
            >
              <InkIcon name="arrow-clockwise" />刷新服务
            </button>
          </div>
          <button v-if="models.service.length" class="manage-service" @click="service = true">
            常用模型<small
              >{{ models.service.filter((m) => models.visible.includes(m)).length }} /
              {{ models.service.length }}</small
            ><InkIcon name="caret-right" />
          </button>
          <router-link v-if="preview" to="/settings#connection" class="link" @click="emit('close')"
            >连接社区服务</router-link
          >
          <p v-else-if="session.preparing" role="status">正在读取模型…</p>
          <small v-else-if="!models.service.length">暂无服务模型</small>
        </template>
      </template>
      <template v-else>
        <div class="model-actions">
          <button v-if="models.personal" type="button" @click="configure({})">
            <InkIcon name="plus" />自定义 API
          </button>
          <button v-if="!settings && !picture" type="button" @click="manage">
            <InkIcon name="sliders-horizontal" />模型设置
          </button>
        </div>
        <button
          class="manage-service"
          v-if="target"
          @click="pick(null)"
          :aria-pressed="!models.tasks[target]"
        >
          {{
            target === 'world'
              ? '暂不指定'
              : target === 'vision'
                ? '随对话模型'
                : target === 'reading'
                  ? '随默认个人 API'
                  : '跟随默认模型'
          }}
          <InkIcon v-if="!models.tasks[target]" name="check" />
        </button>
        <small v-if="slot === 'world' || slot === 'reading'"
          >本机书仅使用个人 API。选好后仍需在书内确认发送。</small
        >
        <p v-if="models.preference(slot) && !active && !session.preparing" role="alert">
          原模型不可用，请重新选择。
        </p>
        <input
          v-if="entries.length > 6"
          v-model="filter"
          aria-label="搜索模型"
          type="search"
          placeholder="搜索模型"
        />
        <template v-for="group in groups" :key="group.title">
          <small class="category">{{ group.title }}</small>
          <div class="model-line" v-for="item in group.items" :key="item.id">
            <button
              type="button"
              :disabled="session.sending"
              class="pick"
              :aria-pressed="item.id === active?.id"
              @click="pick(item)"
            >
              <span
                >{{ modelLabel(item) }}<small>{{ description(item) }}</small></span
              >
              <InkIcon v-if="item.id === active?.id" name="check" />
            </button>
            <button
              v-if="item.personal"
              :aria-label="'编辑 ' + modelLabel(item)"
              @click="configure(item.personal, item)"
            >
              <InkIcon :name="settings ? 'pencil-simple-line' : 'dots-three'" />
            </button>
          </div>
        </template>
        <small v-if="!groups.length && filter">没有匹配的模型</small>
        <p v-else-if="session.preparing" role="status">正在读取模型…</p>
        <p v-else-if="!entries.length && !picture && !settings">
          未选择常用模型。可在模型设置中选择，或添加自己的接口。
        </p>
        <template v-if="picture && !settings">
          <p v-if="!entries.length">当前模型不支持看图。可在个人 API 里选择支持图片的模型。</p>
          <button class="link" @click="emit('detach')">移除附图，切换文字模型</button>
        </template>
      </template>
    </template>
  </div>
</template>
<style scoped>
.assistant-models {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  text-align: left;
}
.assistant-models.editing {
  overflow: visible;
  display: flex;
  flex-direction: column;
}
.model-actions,
.model-line,
.pick,
.manage-service {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.model-line,
.manage-service {
  width: 100%;
  border-bottom: 1px solid var(--hairline-soft);
}
.model-line span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.model-line .pick {
  min-height: 64px;
  flex: 1;
  min-width: 0;
  text-align: left;
  padding: 9px 0;
  line-height: 1.4;
  font-size: 16px;
}
.pick[aria-pressed='true'] {
  font-weight: 600;
}
.model-line .pick small {
  font-size: 12px;
  margin-top: 4px;
  font-weight: 400;
}
.model-line button:not(.pick) {
  color: var(--text-secondary);
  margin-right: -8px;
  min-height: 48px;
  min-width: 48px;
}
label.model-line {
  min-height: 52px;
}
.model-actions button,
.manage-service {
  gap: 6px;
  padding: 0;
  min-height: 48px;
  font-size: 14px;
}
.model-actions button:nth-child(2),
.assistant-models p {
  color: var(--text-secondary);
}
.model-actions svg,
.manage-service svg {
  width: 18px;
  height: 18px;
}
.category {
  padding-top: 16px;
  font-size: 12px;
  letter-spacing: 0.06em;
}
.assistant-models p {
  padding: 12px 0;
  font-size: 14px;
}
.assistant-models p[role='alert'] {
  color: var(--text-primary);
}
.model-tasks {
  border-bottom: 1px solid var(--hairline-soft);
  padding: 0 0 4px;
}
.connection,
.model-tasks button,
.media {
  width: 100%;
  display: flex;
  align-items: center;
  text-align: left;
  gap: 10px;
  min-height: 48px;
  padding: 0;
  font-size: 15px;
  justify-content: space-between;
}
.connection {
  min-height: 64px;
  padding: 10px 0;
  border-bottom: 1px solid var(--hairline-soft);
}
.connection > span {
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 520;
}
.connection span small {
  font-size: 12px;
  margin-top: 4px;
  font-weight: 400;
}
.model-tasks small,
.connection > small,
.manage-service small {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  text-align: right;
  max-width: 58%;
  margin-left: auto;
}
.connection > small {
  flex: none;
}
.model-tasks svg,
.connection svg {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--text-secondary);
}
.model-tasks button > svg:only-child {
  margin-left: auto;
}
.assignments {
  padding-left: 14px;
}
.assignments button,
.media {
  border-top: 1px solid var(--hairline-soft);
  font-size: 14px;
}
.model-actions h3 {
  font-size: 16px;
  margin: 0;
}
section + .model-actions,
section + section {
  margin-top: 14px;
}
.assistant-models > small {
  line-height: 1.6;
}
</style>
