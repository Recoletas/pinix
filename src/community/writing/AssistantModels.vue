<script setup>
import { computed, ref, onMounted, reactive } from 'vue'
import { Check, Settings2 } from 'lucide-vue-next'
import { preview } from '../state'
import { modelLabel } from '../useWritingModels'
import { useTrialSession } from '../useTrialSession'

const props = defineProps({ session: Object, picture: Boolean })
const emit = defineEmits(['close', 'detach'])
const session = props.session || reactive(useTrialSession())
if (!props.session) onMounted(() => session.prepare(false))
const models = session.models
const settings = ref(false)
const filter = ref('')
const visible = computed(() => {
  const items = models.visible
  const chosen = models.selected
  return chosen && !items.includes(chosen) ? [chosen, ...items] : items
})
const options = computed(() => {
  const items = settings.value ? models.list : visible.value
  return items.filter((item) =>
    [item.name, item.model, modelLabel(item)]
      .join(' ')
      .toLowerCase()
      .includes(filter.value.trim().toLowerCase()),
  )
})
function configure() {
  filter.value = ''
  settings.value = !settings.value
}
function pick(item) {
  if (session.selectModel(item)) emit('close')
}
function description(item) {
  return [
    item.local && '本地服务',
    item.id === 'vision' && '支持看图',
    item.byok && !item.free ? '需个人密钥' : item.remaining != null && '今日剩余 ' + item.remaining + ' 次',
  ]
    .filter(Boolean)
    .join(' · ')
}
defineExpose({
  back: computed(() => (settings.value ? configure : undefined)),
  title: computed(() => (settings.value ? '模型设置' : props.picture ? '看图模型' : '选择模型')),
})
</script>
<template>
  <div class="assistant-models">
    <template v-if="preview">
      <p>离线模式下无法调用模型。</p>
      <router-link to="/settings#connection" class="link" @click="emit('close')">连接服务</router-link>
    </template>
    <template v-else>
      <p v-if="!props.session && session.error" role="alert">{{ session.error }}</p>
      <template v-if="picture && !settings">
        <div v-if="models.catalog?.vision" class="model-line">
          <span
            >{{ modelLabel(models.catalog.vision) }}
            <small v-if="models.catalog.vision.remaining != null"
              >今日剩余 {{ models.catalog.vision.remaining }} 次</small
            >
          </span>
          <Check />
        </div>
        <p v-else>尚未配置看图模型。</p>
        <button class="link" @click="emit('detach')">移除附图，切换文字模型</button>
      </template>
      <template v-else-if="models.list.length">
        <p v-if="settings" class="muted">在输入框显示常用模型</p>
        <input
          v-if="(settings ? models.list : visible).length > 6"
          v-model="filter"
          aria-label="搜索模型"
          type="search"
          placeholder="搜索模型"
        />
        <template v-for="item in options" :key="item.id">
          <label v-if="settings" class="model-line">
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
          <button
            v-else
            type="button"
            class="model-line"
            :disabled="session.preparing"
            :aria-pressed="item.id === models.selected?.id"
            @click="pick(item)"
          >
            <span
              >{{ modelLabel(item) }}
              <small>{{ description(item) }}</small>
            </span>
            <Check v-if="item.id === models.selected?.id" />
          </button>
        </template>
        <small v-if="!options.length && filter">没有匹配的模型</small>
      </template>
      <p v-else-if="session.preparing" role="status">正在读取模型…</p>
      <p v-else-if="!session.error">此服务尚未配置文字模型。</p>
      <p v-if="models.menuError" role="alert">{{ models.menuError }}</p>
      <div v-if="settings && models.catalog" class="media-models">
        <div v-if="models.catalog.vision">
          看图<span>{{ modelLabel(models.catalog.vision) }}</span>
        </div>
        <div v-if="models.catalog.drawing">
          试画<span>{{ modelLabel(models.catalog.drawing) }}</span>
        </div>
      </div>
      <div v-if="!picture || settings" class="model-actions">
        <button v-if="!settings && models.list.length" type="button" @click="configure">
          <Settings2 />模型设置
        </button>
        <button
          v-if="settings || !models.list.length"
          type="button"
          :disabled="session.preparing"
          @click="session.prepare(false)"
        >
          刷新列表
        </button>
        <button v-if="settings" type="button" @click="emit('close')">完成</button>
      </div>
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
.model-actions,
.media-models > div,
.assistant-models .model-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.media-models,
.assistant-models p {
  color: var(--text-secondary);
  font-size: 13px;
}
.assistant-models button {
  gap: 6px;
  padding-inline: 0;
  min-height: 44px;
}
.assistant-models .model-line {
  width: 100%;
  min-height: 56px;
  font-size: 16px;
  color: var(--text-primary);
  padding-block: 9px;
  text-align: left;
  white-space: normal;
  border-bottom: 1px solid var(--hairline-soft);
}
.model-line small {
  display: block;
  font-size: 12px;
  color: var(--text-secondary);
}
.assistant-models .model-line input {
  margin: 0;
}
.model-line > svg {
  color: var(--accent);
  flex: none;
}
.model-actions {
  color: var(--text-secondary);
  padding-top: 4px;
}
.media-models > div {
  min-height: 42px;
}
.media-models span {
  text-align: right;
}
</style>
