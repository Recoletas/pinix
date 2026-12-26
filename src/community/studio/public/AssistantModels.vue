<script setup>
import { computed, ref, onMounted, reactive, watch, defineAsyncComponent } from 'vue'
import { preview, sessionScope } from '../../shell/runtime/scope'
import { modelLabel } from './useWritingModels'
import { useTrialSession } from './useTrialSession'
import InkIcon from '../../shell/ui/InkIcon.vue'

const ProviderEditor = defineAsyncComponent(() => import('../assistant/ProviderEditor.vue'))
const props = defineProps({ session: Object, picture: Boolean })
const emit = defineEmits(['close', 'detach'])
const session = props.session || reactive(useTrialSession())
onMounted(() => {
  if (!session.models.catalog && navigator.onLine) void session.prepare(false, undefined, true)
})
const models = session.models
const settings = ref(!props.session)
const edit = ref(null)
const filter = ref('')
const service = ref(false)
const active = computed(() =>
  props.picture && !models.selected?.personal ? models.catalog?.vision : models.selected,
)
const entries = computed(() => {
  const chosen = models.selected
  const list = settings.value ? models.list : models.visible
  const quick = chosen && !list.includes(chosen) ? [chosen, ...list] : list
  if (!props.picture) return quick
  return [
    ...quick.filter((m) => m.personal && m.vision),
    ...(!chosen?.personal && active.value ? [active.value] : []),
  ]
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
  if (props.picture && !item.personal) return emit('close')
  if (session.selectModel(item)) emit('close')
}
function manage() {
  settings.value = true
  filter.value = ''
}
function back() {
  if (edit.value) edit.value = null
  else if (service.value) service.value = false
  else settings.value = false
  filter.value = ''
}
function saved() {
  session.selectModel(models.selected)
  emit('close')
}
watch(sessionScope, () => {
  edit.value = null
  filter.value = ''
})
defineExpose({
  back: computed(() => (edit.value || service.value || (settings.value && props.session) ? back : undefined)),
  title: computed(() =>
    edit.value
      ? edit.value.id
        ? '编辑 API'
        : '自定义 API'
      : service.value
        ? '常用模型'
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
    <ProviderEditor v-if="edit" :models="models" :provider="edit" @saved="saved" @removed="back" />
    <template v-else>
      <p v-if="!props.session && session.error" role="alert">{{ session.error }}</p>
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
      <template v-else>
        <div class="model-actions">
          <button v-if="models.personal" type="button" @click="edit = {}">
            <InkIcon name="plus" />自定义 API
          </button>
          <button
            v-if="!settings && !picture"
            type="button"
            @click="manage"
          >
            <InkIcon name="sliders-horizontal" />模型设置
          </button>
          <button
            v-if="settings && !preview"
            type="button"
            :disabled="session.preparing"
            @click="session.prepare(false, undefined, true)"
          >
            <InkIcon name="arrow-clockwise" />刷新服务
          </button>
        </div>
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
              @click="edit = item.personal"
            >
              <InkIcon :name="settings ? 'pencil-simple-line' : 'dots-three'" />
            </button>
          </div>
        </template>
        <small v-if="!groups.length && filter">没有匹配的模型</small>
        <p v-else-if="session.preparing" role="status">正在读取模型…</p>
        <p v-else-if="!entries.length && !picture">未选择常用模型。可在模型设置中选择，或添加自己的接口。</p>
        <template v-if="picture">
          <p v-if="!entries.length">当前模型不支持看图。可在个人 API 里选择支持图片的模型。</p>
          <button class="link" @click="emit('detach')">移除附图，切换文字模型</button>
        </template>
        <button v-if="settings && models.service.length" class="manage-service" @click="service = true">
          常用模型<InkIcon name="caret-right" />
        </button>
        <router-link v-if="preview && settings" to="/settings#connection" class="link" @click="emit('close')"
          >连接社区服务</router-link
        >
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
</style>
