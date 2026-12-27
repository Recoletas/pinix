<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  chatApi,
  messagesApi,
  modelConfig,
  providerUrls,
  readKey,
  browserKeys,
} from '../../../platform/network/personalProvider'
import {
  worldMode,
  deltaVersion,
  deltaPrompt,
  probeLine,
  verifyProbe,
} from '../../../services/reading/worldDelta'
import { listProviderModels, testProvider, providerTurn } from '../../../services/writing/providerClient'
import { sessionScope } from '../../shell/runtime/scope'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ models: Object, provider: Object, task: String, focus: String })
const emit = defineEmits(['saved', 'removed'])
const owner = sessionScope()
let existing = props.provider?.id ? props.provider : null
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
    form.models.findIndex((m) => (props.focus || props.models.selected?.id)?.endsWith(':' + m.id)),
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
const endpoints = computed(() => {
  try {
    return providerUrls(form)
  } catch {
    return ''
  }
})
const url = computed(() => endpoints.value?.text)
const originalUrl = existing && providerUrls(existing).text
const advanced = ref(!existing)
const changed = computed(() => !!existing && (url.value !== originalUrl || form.api !== existing.api))
const count = computed(() => form.models.filter((m) => m.favorite && m.model).length)
const added = computed(() => new Map(form.models.map((m, i) => [m.model, i])))
const selectedModel = computed(() => active.value.name || active.value.model)
const verified = ref(new Set(form.models.filter((m) => m.tools).map((m) => m.model)))

const trust = ref(!!existing?.remember)
const promptTrust = ref(!existing?.remember)
const worlds = ref(
  new Map(form.models.filter((m) => m.world?.version === deltaVersion).map((m) => [m.model, { ...m.world }])),
)
const world = computed(() => worlds.value.get(active.value.model))
const worldLabel = computed(
  () => ({ tools: '工具', schema: '严格 JSON', quotes: '摘录原句' })[worldMode({ world: world.value })],
)
function invalidate() {
  verified.value.clear()
  worlds.value.clear()
}
watch(key, invalidate, { flush: 'sync' })
watch(
  () => form.remember,
  (on) => {
    if (!on) {
      trust.value = false
      promptTrust.value = true
    }
  },
  { flush: 'sync' },
)
let controller,
  hadKey = false
function preset(minimax) {
  form.exact = false
  form.api = minimax ? messagesApi : chatApi
  form.baseUrl = minimax ? 'https://api.minimaxi.com/anthropic' : 'https://api.deepseek.com'
  form.name = minimax ? 'MiniMax' : 'DeepSeek'
  selected.value = 0
  form.models = minimax ? [blank('MiniMax-M3.1-Flash')] : [blank('deepseek-flash')]
  advanced.value = false
}
watch(
  [() => form.api, () => form.baseUrl, () => form.exact],
  () => {
    invalidate()
    trust.value = false
    form.remember = false
    if (['MiniMax', 'DeepSeek'].includes(form.name)) form.name = ''
    key.value = ''
    search.value = ''
    catalog.value = []
    retained.value = !!existing && !changed.value && hadKey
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
    hadKey = !!saved
    retained.value = hadKey && !changed.value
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
}
function include(model) {
  const index = added.value.get(model)
  if (index == null) return add(model)
  selected.value = index
  active.value.favorite = !active.value.favorite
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
      existing = await props.models.forgetKey(owner, existing)
      form.authorization = existing.authorization
      form.remember = false
      invalidate()
      hadKey = retained.value = false
      key.value = ''
      confirm.value = ''
      return
    }
    if (action === 'delete') {
      await props.models.deleteProvider(owner, existing)
      emit('removed')
      return
    }
    providerUrls(form)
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
    if (action === 'save' || action === 'use') {
      if (action === 'use' && props.task === 'vision' && !active.value.vision)
        throw Error('请先确认此模型支持看图。')
      if (browserKeys && form.remember && !trust.value) throw Error('请确认这是个人设备，或关闭记住密钥。')
      const item = await props.models.saveProvider(
        owner,
        form,
        key.value,
        selected.value,
        verified.value,
        worlds.value,
      )
      if (!signal.aborted && owner === sessionScope())
        emit('saved', action === 'use' ? item : null, item.personal.remember)
    } else if (['tools', 'schema'].includes(action)) {
      const { messages, tools, schema } = deltaPrompt([{ raw: probeLine }], [], action)
      const reply = await providerTurn(config, messages, {
        task: 'world',
        tools,
        schema,
        signal: timeout,
        maxOutput: Math.min(2048, config.maxOutputTokens || 2048),
      })
      verifyProbe(reply, action)
      worlds.value.set(config.model, {
        ...world.value,
        [action]: true,
        version: deltaVersion,
        mode: action,
        reported: reply.model,
      })
      result.value =
        worldLabel.value +
        '已验证 · ' +
        (reply.usage?.totalTokens != null ? reply.usage.totalTokens + ' tokens' : '用量未知') +
        ' · 保存后生效'
    } else {
      if (action === 'tool') verified.value.delete(config.model)
      result.value = await testProvider(config, timeout, action === 'tool')
      if (action === 'tool') verified.value.add(config.model)
    }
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
        <div v-if="!existing" class="presets">
          <small>快速填写</small>
          <button type="button" @click="preset(true)">MiniMax</button>
          <button type="button" @click="preset(false)">DeepSeek</button>
        </div>
        <label class="provider-name"
          >连接名称<input v-model.trim="form.name" maxlength="60" placeholder="默认使用接口域名"
        /></label>
        <details :open="advanced" @toggle="advanced = $event.target.open">
          <summary>
            接口设置<small>{{ form.api === chatApi ? 'OpenAI' : 'Anthropic' }}</small
            ><InkIcon name="caret-down" />
          </summary>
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

          <label class="check"><input v-model="form.exact" type="checkbox" />使用完整请求地址</label>
        </details>
        <small class="endpoint" v-if="url" dir="ltr">{{ url }}</small>
        <small v-if="changed">地址或协议已变更。需重新填密钥，保存后原有选择会停用。</small>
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
        <template v-if="browserKeys">
          <label class="check"><input type="checkbox" v-model="form.remember" />在此浏览器记住密钥</label>
          <label v-if="form.remember && promptTrust" class="check trust"
            ><input
              type="checkbox"
              v-model="trust"
            />这是我的个人设备，其他能使用此浏览器的人也可能调用此连接。</label
          >
          <small class="key-note">{{
            form.remember
              ? existing?.remember && retained
                ? '已在此浏览器保存'
                : '保存后仅在当前站点与账号可用'
              : '仅本页可用，刷新后需重新输入。'
          }}</small>
        </template>
        <small v-else class="key-note">密钥仅保存在本机安全存储。</small>
        <div class="model-label">
          <span>模型目录 · 常用 {{ count }}</span>
          <button type="button" v-if="!url || endpoints.models" @click="run('catalog')">
            {{ busy === 'catalog' ? '获取中…' : catalog.length ? '刷新目录' : '获取模型' }}
          </button>
          <small v-else>请手填模型 ID</small>
        </div>
        <div v-if="catalog.length" class="catalog">
          <input type="search" v-model="search" aria-label="筛选模型" placeholder="搜索并勾选常用模型" />
          <div class="hits">
            <button
              v-for="model in matches"
              type="button"
              :key="model"
              :aria-pressed="!!form.models[added.get(model)]?.favorite"
              @click="include(model)"
            >
              <span>{{ model }}</span>
              <InkIcon v-if="form.models[added.get(model)]?.favorite" name="check" />
            </button>
            <small v-if="!matches.length">没有匹配的模型</small>
          </div>
          <button type="button" @click="catalog = []">收起目录</button>
        </div>
        <div class="models">
          <div v-for="(item, i) in form.models" :key="item.id" class="model">
            <button
              v-if="form.models.length > 1"
              type="button"
              :aria-label="'选中模型 ' + (i + 1)"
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
              type="button"
              :aria-label="'常用模型 ' + (i + 1)"
              :aria-pressed="item.favorite"
              @click="item.favorite = !item.favorite"
            >
              <InkIcon :name="item.favorite ? 'bookmark-fill' : 'bookmark'" />
            </button>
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
          <small>书签标记常用</small>
        </div>
        <details>
          <summary>
            名称与能力<small>{{ selectedModel }}</small
            ><InkIcon name="caret-down" />
          </summary>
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
          <button type="button" class="test-tools" @click="run('tool')">
            {{ verified.has(active.model) ? '工具已验证 · 重测' : '测试工具调用' }}
          </button>
        </details>
        <details :open="task === 'world'">
          <summary>
            世界整理<small>{{ worldLabel }}</small
            ><InkIcon name="caret-down" />
          </summary>
          <small>只发送一句交票示例，核对原句和方向。每次验证请求一次，可能计费。</small>
          <div class="world-probe">
            <button type="button" @click="run('tools')">
              {{ world?.tools ? '重测整理工具' : '验证整理工具' }}
            </button>
            <button v-if="form.api === chatApi" type="button" @click="run('schema')">
              {{ world?.schema ? '重测严格 JSON' : '验证严格 JSON' }}
            </button>
          </div>
          <div v-if="world" class="protocol">
            <template
              v-for="[mode, title] in [
                ['tools', '工具'],
                ['schema', '严格 JSON'],
                ['quotes', '摘录原句'],
              ]"
              :key="mode"
            >
              <button
                v-if="world[mode] || mode === 'quotes'"
                type="button"
                :aria-pressed="world.mode === mode"
                @click="world.mode = mode"
              >
                {{ title }}
              </button>
            </template>
          </div>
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
      <small v-else class="testing"
        >{{ selectedModel ? '当前选中 ' + selectedModel + ' · ' : '' }}测试可能计费</small
      >
      <div v-if="confirm">
        <button type="button" @click="confirm = ''">取消</button>
        <button type="button" class="danger" :disabled="!!busy" @click="run(confirm)">
          确认{{ confirm === 'delete' ? '删除' : '忘记' }}
        </button>
      </div>
      <div v-else-if="busy && !['save', 'use'].includes(busy)">
        <span role="status">{{ busy === 'catalog' ? '正在获取模型…' : '正在测试…' }}</span>
        <button type="button" @click="controller.abort()">停止</button>
      </div>
      <div v-else>
        <button type="button" :disabled="!!busy" @click="run('test')">测试连接</button>
        <button type="submit" :disabled="!!busy" class="action">保存</button>
        <button type="button" :disabled="!!busy" @click="run('use')">保存并使用</button>
      </div>
    </div>
  </form>
</template>
<style scoped>
.provider-form .trust {
  align-items: flex-start;
  line-height: 1.6;
  font-size: 13px;
  color: var(--text-secondary);
}
.trust input {
  flex: none;
  margin-top: 3px;
}
.world-probe {
  display: flex;
  gap: 12px;
}
.world-probe button {
  flex: 1;
  min-height: 44px;
  padding: 0;
  font-size: 14px;
}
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
.model button {
  min-width: 36px;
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
.hits {
  max-height: 190px;
  overflow: auto;
  overscroll-behavior: contain;
}
.catalog {
  margin: 0 0 12px;
}
.catalog button > span {
  flex: 1;
}
.hits button {
  border-bottom: 1px solid var(--hairline-soft);
}
.hits button svg {
  flex: none;
  width: 18px;
  height: 18px;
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
summary small,
.testing {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
summary small {
  margin-left: auto;
}
summary svg {
  flex: none;
}
.provider-name {
  margin-bottom: 12px;
}
.footer > div {
  gap: 5px;
}
.footer button {
  white-space: nowrap;
}
.footer button:last-child {
  flex: 1.4;
}
.endpoint {
  font:
    12px/1.4 ui-monospace,
    monospace;
  user-select: text;
}
.protocol button {
  font-size: 13px;
}
</style>
