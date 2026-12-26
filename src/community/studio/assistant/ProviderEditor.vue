<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  chatApi,
  messagesApi,
  modelConfig,
  providerUrls,
  readKey,
  changeKey,
  memoryOnly,
} from '../../../platform/network/personalProvider'
import { listProviderModels, testProvider } from '../../../services/writing/providerClient'
import { sessionScope } from '../../shell/runtime/scope'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ models: Object, provider: Object })
const emit = defineEmits(['saved', 'removed'])
const owner = sessionScope()
const existing = props.provider?.id ? props.provider : null
const blank = (model = '') => ({ id: crypto.randomUUID(), model, name: '', favorite: true })
const form = reactive(
  existing
    ? { ...existing, models: existing.models.map((m) => ({ ...m })) }
    : {
        id: crypto.randomUUID(),
        name: '',
        baseUrl: '',
        api: chatApi,
        models: [blank()],
      },
)
const selected = ref(
  Math.max(
    0,
    form.models.findIndex((m) => props.models.selected?.id.endsWith(':' + m.id)),
  ),
)
const active = computed(() => form.models[selected.value])
const key = ref(''),
  retained = ref(false),
  busy = ref(''),
  issue = ref(''),
  result = ref('')
const confirm = ref(''),
  catalog = ref([]),
  search = ref('')
const matches = computed(() =>
  catalog.value.filter((id) => id.toLowerCase().includes(search.value.trim().toLowerCase())),
)
const url = computed(() => {
  try {
    return providerUrls(form.baseUrl, form.api).text
  } catch {
    return ''
  }
})
const originalUrl = existing && providerUrls(existing.baseUrl, existing.api).text
let controller
function preset(minimax) {
  form.api = minimax ? messagesApi : chatApi
  form.baseUrl = minimax ? 'https://api.minimaxi.com/anthropic' : 'https://api.deepseek.com'
  form.name = minimax ? 'MiniMax' : 'DeepSeek'
  selected.value = 0
  form.models = minimax
    ? [blank('MiniMax-M3.1-Flash'), blank('DeepSeek-Flash')]
    : [blank('deepseek-flash')]
}
watch(
  [() => form.api, () => form.baseUrl],
  () => {
    if (['MiniMax', 'DeepSeek'].includes(form.name)) form.name = ''
    key.value = ''
    search.value = ''
    catalog.value = []
    retained.value = false
  },
  { flush: 'sync' },
)
watch([form, selected, key], () => {
  result.value = issue.value = confirm.value = ''
  controller?.abort()
})
watch(sessionScope, () => emit('removed'))
const fields = ref()
// The keyboard resizes the sheet after the initial focus scroll.
watch(fields, (area, _, cleanup) => {
  if (!area) return
  const view = new ResizeObserver(() => {
    const input = document.activeElement
    if (area.contains(input)) input.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  })
  view.observe(area)
  cleanup(() => view.disconnect())
})
onMounted(async () => {
  if (!existing) return
  try {
    const saved = await readKey(owner, existing)
    retained.value = !!saved && url.value === originalUrl
  } catch {
    issue.value = '无法读取此设备上的密钥，请重新填写。'
  }
})
onBeforeUnmount(() => controller?.abort())

function add(model = '') {
  const found = form.models.findIndex((m) => m.model === model)
  if (found >= 0) selected.value = found
  else if (!active.value.model.trim()) active.value.model = model
  else selected.value = form.models.push(blank(model)) - 1
  catalog.value = []
}
function remove(index) {
  form.models.splice(index, 1)
  selected.value = Math.min(selected.value - Number(index < selected.value), form.models.length - 1)
}
async function run(action) {
  if (busy.value || owner !== sessionScope()) return
  busy.value = action
  result.value = issue.value = ''
  controller = new AbortController()
  const { signal } = controller
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(45000)])
  try {
    if (action === 'forget') {
      await changeKey(owner, existing, null)
      retained.value = false
      key.value = ''
      confirm.value = ''
      return
    }
    if (action === 'delete') {
      await props.models.deleteProvider(owner, existing)
      emit('removed')
      return
    }
    providerUrls(form.baseUrl, form.api)
    const secret =
      key.value.trim() || (retained.value && url.value === originalUrl && (await readKey(owner, existing)))
    signal.throwIfAborted()
    if (!secret) throw Error('请填写 API Key。')
    if (action === 'catalog') {
      catalog.value = await listProviderModels(form, secret, timeout)
      search.value = ''
      return
    }
    const config = modelConfig(form, active.value, secret)
    if (action === 'save') {
      await props.models.saveProvider(owner, form, secret, selected.value)
      emit('saved')
    } else result.value = await testProvider(config, timeout, action === 'tool')
  } catch (e) {
    if (!signal.aborted) issue.value = e.name === 'TimeoutError' ? '请求超时，请检查接口。' : e.message
  } finally {
    busy.value = ''
  }
}
</script>
<template>
  <form class="provider-form" autocomplete="off" @submit.prevent="run('save')">
    <div class="provider-fields" ref="fields">
      <fieldset :disabled="!!busy">
        <div class="protocol">
          <button
            type="button"
            v-for="[api, label] in [
              [chatApi, 'OpenAI 兼容'],
              [messagesApi, 'Anthropic 兼容'],
            ]"
            :key="api"
            :aria-pressed="form.api === api"
            @click="form.api = api"
          >
            {{ label }}
          </button>
        </div>
        <div v-if="!existing" class="presets">
          <small>快速填写</small>
          <button type="button" @click="preset(true)">MiniMax</button>
          <button type="button" @click="preset(false)">DeepSeek</button>
        </div>
        <label
          >API 地址
          <input
            aria-label="API 地址"
            v-model.trim="form.baseUrl"
            maxlength="2048"
            inputmode="url"
            autocapitalize="off"
            spellcheck="false"
            placeholder="https://…/v1"
          />
        </label>
        <small class="endpoint" v-if="url">{{ url }}</small>
        <label
          >API Key
          <input
            aria-label="API Key"
            v-model="key"
            type="password"
            maxlength="8192"
            autocomplete="new-password"
            spellcheck="false"
            :placeholder="retained ? '已保存，填入新密钥可更换' : '粘贴你的密钥'"
          />
        </label>
        <small class="key-note">{{
          memoryOnly ? '仅本页可用，刷新后需重新输入。' : '密钥仅保存在本机安全存储。'
        }}</small>
        <div class="model-label">
          模型 ID
          <button type="button" @click="run('catalog')">
            {{ busy === 'catalog' ? '正在获取…' : '获取模型' }}
          </button>
        </div>
        <div v-if="catalog.length" class="catalog">
          <input
            v-if="catalog.length > 5"
            type="search"
            v-model="search"
            aria-label="筛选模型"
            placeholder="筛选模型"
          />
          <button v-for="model in matches" type="button" :key="model" @click="add(model)">{{ model }}</button>
          <button type="button" @click="catalog = []">手动填写</button>
        </div>
        <div class="models">
          <div v-for="(item, i) in form.models" :key="item.id" class="model">
            <button
              v-if="form.models.length > 1"
              type="button"
              :aria-label="'使用模型 ' + (i + 1)"
              :aria-pressed="selected === i"
              @click="selected = i"
            >
              <InkIcon v-if="selected === i" name="check" />
              <span v-else>{{ i + 1 }}</span>
            </button>
            <input
              :aria-label="i ? '模型 ID ' + (i + 1) : '模型 ID'"
              v-model.trim="item.model"
              maxlength="240"
              autocapitalize="off"
              spellcheck="false"
              placeholder="供应商提供的模型 ID"
              @focus="selected = i"
            />
            <button
              v-if="form.models.length > 1"
              type="button"
              :aria-label="'移除模型 ' + (i + 1)"
              @click="remove(i)"
            >
              <InkIcon name="x" />
            </button>
          </div>
        </div>
        <div class="model-label">
          <button type="button" @click="add()"><InkIcon name="plus" />添加模型</button>
          <label class="check"><input type="checkbox" v-model="active.favorite" />常用</label>
        </div>
        <details>
          <summary>名称与能力<InkIcon name="caret-down" /></summary>
          <label>供应商名称<input v-model="form.name" maxlength="60" placeholder="默认显示接口域名" /></label>
          <label
            >当前模型别名<input v-model="active.name" maxlength="48" placeholder="在底栏显示的短名"
          /></label>
          <label class="check"><input v-model="active.vision" type="checkbox" />此模型支持看图</label>
          <div class="capacity">
            <label
              >上下文窗口<input inputmode="numeric" v-model.trim="active.contextWindow" placeholder="可选"
            /></label>
            <label
              >最大输出<input inputmode="numeric" v-model.trim="active.maxOutputTokens" placeholder="可选"
            /></label>
          </div>
          <button type="button" class="test-tools" @click="run('tool')">测试工具调用</button>
        </details>
        <div v-if="existing" class="manage">
          <button v-if="retained" type="button" @click="confirm = 'forget'">忘记密钥</button>
          <button type="button" @click="confirm = 'delete'">删除供应商</button>
        </div>
      </fieldset>
    </div>
    <div class="footer">
      <p v-if="issue" role="alert">{{ issue }}</p>
      <small v-else-if="result" role="status">{{ result }}</small>
      <small v-else-if="confirm">{{
        confirm === 'delete' ? '将删除这个供应商的所有模型和密钥。' : '下次使用需重新输入密钥。'
      }}</small>
      <small v-else>测试只发送短请求，可能计费。</small>
      <div v-if="confirm">
        <button type="button" @click="confirm = ''">取消</button>
        <button type="button" class="danger" :disabled="!!busy" @click="run(confirm)">
          确认{{ confirm === 'delete' ? '删除' : '忘记' }}
        </button>
      </div>
      <div v-else-if="busy && busy !== 'save'">
        <span role="status">{{ busy === 'catalog' ? '正在获取模型…' : '正在测试…' }}</span>
        <button type="button" @click="controller.abort()">停止</button>
      </div>
      <div v-else>
        <button type="button" :disabled="!!busy" @click="run('test')">测试连接</button>
        <button type="submit" :disabled="!!busy" class="action">保存并使用</button>
      </div>
    </div>
  </form>
</template>
<style scoped>
.provider-form {
  display: flex;
  flex-direction: column;
  min-height: 0;
  font-size: 14px;
}
fieldset {
  padding: 0;
  border: 0;
  margin: 0;
  min-inline-size: 0;
}
.provider-fields {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scroll-padding-block: 12px;
}
label {
  display: block;
  color: var(--text-secondary);
  font-size: 13px;
}
label:not(.check) {
  margin-top: 12px;
}
.provider-form input:not([type='checkbox']) {
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  margin-top: 5px;
  min-height: 46px;
  background: var(--surface-workbench-muted);
  color: var(--text-primary);
  font: 16px/1.45 var(--font-interface);
}
.provider-form button {
  padding: 0;
  min-height: 46px;
  font-weight: 530;
}
.protocol,
.presets,
.model,
.model-label,
summary,
.footer > div,
.capacity,
.manage,
.check {
  display: flex;
  align-items: center;
  gap: 14px;
}
.protocol {
  background: var(--surface-workbench-muted);
  padding: 3px;
  border-radius: 14px;
  gap: 3px;
}
.protocol button {
  flex: 1;
  min-height: 42px;
  color: var(--text-secondary);
  font-size: 14px;
}
.protocol [aria-pressed='true'] {
  background: var(--surface-workbench);
  color: var(--text-primary);
  font-weight: 620;
  border-radius: 11px;
  box-shadow: 0 1px 3px #0001;
}
.endpoint,
.key-note,
.footer small {
  margin-top: 6px;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.endpoint {
  font-variant-numeric: tabular-nums;
}
.presets {
  gap: 18px;
}
.presets + label {
  margin-top: 0;
}
.model-label,
summary,
.footer > div,
.manage {
  justify-content: space-between;
}
.model-label {
  color: var(--text-secondary);
  font-size: 13px;
  margin-top: 4px;
}
.model-label button,
.check {
  color: var(--text-primary);
  font-size: 14px;
}
.check {
  gap: 7px;
  min-height: 44px;
}
.model {
  gap: 0;
  min-width: 0;
}
.model + .model {
  margin-top: 5px;
}
.model button {
  color: var(--text-secondary);
}
.model [aria-pressed='true'] {
  color: var(--text-primary);
}
.model .model-index {
  width: 24px;
}
.model button:last-child {
  margin-right: -10px;
}
.model button:first-child {
  margin-left: -10px;
}
.provider-form .model input {
  margin: 0;
  flex: 1;
}
.model svg,
summary svg,
.model-label svg {
  width: 17px;
  height: 17px;
}
.catalog {
  max-height: 176px;
  overflow: auto;
  overscroll-behavior: contain;
}
.catalog button {
  width: 100%;
  text-align: left;
  justify-content: flex-start;
  overflow-wrap: anywhere;
}
summary {
  min-height: 48px;
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
details {
  border-top: 1px solid var(--hairline-soft);
}
details[open] svg {
  transform: rotate(180deg);
}
.footer {
  flex: none;
  background: var(--surface-workbench);
  padding: 6px 0 0;
  border-top: 1px solid var(--hairline-soft);
}
.footer small {
  margin: 0 0 6px;
}
.footer > div > * {
  flex: 1;
}
.footer[role='alert'],
.footer p {
  font-size: 13px;
}
</style>
