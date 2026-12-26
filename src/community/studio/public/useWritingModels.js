import { computed, shallowRef, watch, toValue } from 'vue'
import { getItem, setItem } from '../../../composables/useStorage'
import { apiModelSource, useAssistantModelMenu } from '../../../composables/useAssistantModelMenu'
import {
  changeKey,
  modelConfig,
  readKey,
  providerUrls,
  forgetPageKeys,
} from '../../../platform/network/personalProvider'
import { me, sessionScope } from '../../shell/runtime/scope'

export function modelLabel(item) {
  if (item?.name) return item.name
  if (item?.model === 'MiniMax-M3.1-Flash') return 'M3.1 Flash'
  if (item?.model === 'deepseek-flash') return 'DeepSeek Flash'
  return item?.model || ''
}

const providersKey = (owner) => 'pinix.providers:' + owner
const providers = shallowRef([])
// Never restore permission to spend from a copied tab or a page reload.
export const readingSession = shallowRef()
const tasks = shallowRef({})
const taskKey = () => 'pinix.assistant.tasks:' + sessionScope()
export const modelTasks = {
  chat: '对话',
  writing: '改写与续写',
  vision: '看图',
  story: '定制短篇',
  reading: '阅读问答',
  world: '世界整理',
}
const privateTask = (slot) => slot === 'world' || slot === 'reading'

const choice = shallowRef(),
  publicChoice = shallowRef()
const publicKey = () => 'pinix.community.selected:' + sessionScope()
const key = () => 'pinix.assistant.selected:' + sessionScope()
function reload() {
  providers.value = getItem(providersKey(sessionScope())) || []
  tasks.value = getItem(taskKey()) || {}
  choice.value = getItem(key())
  publicChoice.value = getItem(publicKey())
}
watch(
  sessionScope,
  () => {
    readingSession.value = null
    forgetPageKeys()
    reload()
  },
  { immediate: true, flush: 'sync' }
)
window.addEventListener('storage', (event) => {
  if (![key(), publicKey(), taskKey(), providersKey(sessionScope()), null].includes(event.key)) return
  const previous = tasks.value.world?.id
  reload()
  if (previous !== tasks.value.world?.id) readingSession.value = null
})

function personalItem(p, item) {
  return {
    ...item,
    id: 'personal:' + p.id + ':' + item.id,
    provider: p.name || new URL(p.baseUrl).hostname,
    personal: p,
    local: false,
  }
}
function select(item, forManuscript, task) {
  const preference = item && { id: item.id, model: item.model }
  if (forManuscript && task) {
    const next = { ...tasks.value }
    if (item) next[task] = preference
    else delete next[task]
    if (!setItem(taskKey(), next)) throw Error('无法保存任务模型，请检查本机存储。')
    if (task === 'world' && tasks.value.world?.id !== item?.id) readingSession.value = null
    tasks.value = next
    return
  }
  if (!setItem(forManuscript ? key() : publicKey(), preference))
    throw Error('无法保存模型选择，请检查本机存储。')
  if (forManuscript) choice.value = preference
  else publicChoice.value = preference
}
async function saveProvider(scope, profile, secret, index, verified) {
  const previous = providers.value.find((p) => p.id === profile.id)
  const urls = providerUrls(profile)
  const changed = previous && (previous.api !== profile.api || providerUrls(previous).text !== urls.text)
  const oldKey = previous && !changed ? await readKey(scope, previous) : null
  const apiKey = secret.trim() || oldKey
  if (!apiKey) throw Error('请填写 API Key。')
  const models = profile.models.map((m) => {
    const { model, contextWindow, maxOutputTokens } = modelConfig(profile, m, apiKey)
    return {
      // An endpoint change invalidates even older selections that only recorded the two IDs.
      id:
        changed || previous?.models.some((old) => old.id === m.id && old.model !== model)
          ? crypto.randomUUID()
          : m.id,
      model,
      name: m.name.trim(),
      contextWindow,
      maxOutputTokens,
      vision: !!m.vision,
      tools: verified.has(model),
      favorite: !!m.favorite,
    }
  })
  if (new Set(models.map((m) => m.model)).size !== models.length)
    throw Error('同一个接口下的模型 ID 不能重复。')
  const saved = {
    id: profile.id,
    name: profile.name.trim(),
    baseUrl: profile.baseUrl.trim(),
    api: profile.api,
    exact: !!profile.exact,
    models,
  }
  const next = previous
    ? providers.value.map((p) => (p === previous ? saved : p))
    : [...providers.value, saved]
  if (scope !== sessionScope()) throw Error('账号已切换，请重新打开模型设置。')
  saved.authorization = oldKey === apiKey ? previous.authorization : crypto.randomUUID()
  if (oldKey !== apiKey) await changeKey(scope, saved, apiKey)
  if (scope !== sessionScope() || !setItem(providersKey(scope), next)) {
    if (oldKey !== apiKey) await changeKey(scope, saved, oldKey)
    throw Error('未保存，请检查账号和本机存储。')
  }
  providers.value = next
  if (changed) await changeKey(scope, previous, null)
  return personalItem(saved, models[index])
}
async function forgetKey(scope, provider) {
  if (scope !== sessionScope()) return
  if (tasks.value.world?.id.startsWith('personal:' + provider.id + ':')) readingSession.value = null
  await changeKey(scope, provider, null)
}
async function deleteProvider(scope, provider) {
  if (scope !== sessionScope()) return
  const next = providers.value.filter((p) => p.id !== provider.id)
  await forgetKey(scope, provider)
  if (!setItem(providersKey(scope), next)) throw Error('模型目录未更新。')
  if (scope === sessionScope()) providers.value = next
  // Keep the missing choice until the author explicitly picks a new destination.
}

// Community drafts require the server's scope and publication checks.
export function useWritingModels(personal = true, task = '') {
  const picture = shallowRef(false)
  const slot = computed(() =>
    personal && picture.value && toValue(task) === 'chat' ? 'vision' : toValue(task)
  )
  const catalog = shallowRef()
  const service = computed(() => catalog.value?.models || [])
  const vision = computed(() => catalog.value?.vision && { ...catalog.value.vision, id: 'vision' })
  const mine = computed(() =>
    personal ? providers.value.flatMap((p) => p.models.map((m) => personalItem(p, m))) : []
  )
  const list = computed(() => [...mine.value, ...service.value])
  const menu = useAssistantModelMenu(apiModelSource, service, sessionScope)
  function options(forTask, quick = false) {
    const items = quick ? mine.value.filter((m) => m.favorite) : mine.value
    if (privateTask(forTask)) return items
    if (forTask === 'vision') {
      return [...items.filter((m) => m.vision), ...(vision.value ? [vision.value] : [])]
    }
    return quick ? [...items, ...menu.visible.value] : list.value
  }
  function preference(forTask) {
    if (!personal)
      return publicChoice.value || (!choice.value?.id.startsWith('personal:') ? choice.value : undefined)
    if (tasks.value[forTask]) return tasks.value[forTask]
    if (forTask === 'world') return
    if (forTask === 'vision') return tasks.value.chat || choice.value
    if (forTask === 'reading' && !choice.value?.id.startsWith('personal:')) return
    return choice.value
  }
  function current(forTask) {
    const requested = preference(forTask)
    if (privateTask(forTask) && !requested) return
    const items = forTask === 'vision' && !tasks.value.vision ? list.value : options(forTask)
    return requested
      ? items.find((item) => item.id === requested.id && item.model === requested.model)
      : service.value[0]
  }
  const chosen = computed(() => preference(slot.value))
  const visible = computed(() => options(slot.value, true))
  const selected = computed(() => current(slot.value))
  const quota = computed(() => {
    const item = selected.value
    if (item?.personal) {
      const model = { ...item, remaining: Infinity }
      return { ...model, vision: item.vision ? model : null }
    }
    if (!item || !me.value || !catalog.value?.authenticated) return null
    return { ...item, vision: catalog.value.vision }
  })
  function load(data, carry) {
    catalog.value = data && { ...data, authenticated: Boolean(me.value) }
    if (
      carry &&
      !carry.id.startsWith('personal:') &&
      service.value.some((m) => m.id === carry.id && m.model === carry.model)
    )
      select(carry, personal, slot.value)
  }
  function debit(result, picture) {
    const current = catalog.value
    if (picture) catalog.value = { ...current, vision: { ...current.vision, remaining: result.remaining } }
    else
      catalog.value = {
        ...current,
        models: service.value.map((item) => ({ ...item, ...result.limits[item.id] })),
      }
  }
  return {
    catalog,
    choice: chosen,
    list,
    visible,
    service,
    menuError: menu.error,
    toggle: menu.toggle,
    selected,
    quota,
    load,
    slot,
    privateOnly: computed(() => privateTask(slot.value)),
    vision,
    picture,
    tasks,
    current,
    options,
    preference,
    select: (item, forTask = slot.value) => select(item, personal, forTask),
    debit,
    providers,
    personal,
    saveProvider,
    forgetKey,
    deleteProvider,
  }
}
