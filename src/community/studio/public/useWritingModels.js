import { computed, shallowRef, watch } from 'vue'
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
const choice = shallowRef(),
  publicChoice = shallowRef()
const publicKey = () => 'pinix.community.selected:' + sessionScope()
const key = () => 'pinix.assistant.selected:' + sessionScope()
function reload() {
  providers.value = getItem(providersKey(sessionScope())) || []
  choice.value = getItem(key())
  publicChoice.value = getItem(publicKey())
}
watch(
  sessionScope,
  () => {
    forgetPageKeys()
    reload()
  },
  { immediate: true, flush: 'sync' },
)
window.addEventListener('storage', (event) => {
  if ([key(), publicKey(), providersKey(sessionScope()), null].includes(event.key)) reload()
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
function select(item, forManuscript = true) {
  const preference = { id: item.id, model: item.model }
  if (!setItem(forManuscript ? key() : publicKey(), preference))
    throw Error('无法保存模型选择，请检查本机存储。')
  if (forManuscript) choice.value = preference
  else publicChoice.value = preference
}
async function saveProvider(scope, profile, secret, index) {
  const previous = providers.value.find((p) => p.id === profile.id)
  const urls = providerUrls(profile.baseUrl, profile.api)
  const changed =
    previous &&
    (previous.api !== profile.api || providerUrls(previous.baseUrl, previous.api).text !== urls.text)
  const apiKey = secret.trim() || (!changed && previous && (await readKey(scope, previous)))
  if (!apiKey) throw Error('请填写 API Key。')
  const models = profile.models.map((m) => {
    const { model, contextWindow, maxOutputTokens } = modelConfig(profile, m, apiKey)
    return {
      id: m.id,
      model,
      name: m.name.trim(),
      contextWindow,
      maxOutputTokens,
      vision: !!m.vision,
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
    models,
  }
  const next = [saved, ...providers.value.filter((p) => p.id !== profile.id)]
  if (scope !== sessionScope()) throw Error('账号已切换，请重新打开模型设置。')
  await changeKey(scope, saved, apiKey)
  if (!setItem(providersKey(scope), next)) throw Error('无法保存模型目录，请检查本机存储。')
  if (scope === sessionScope()) {
    providers.value = next
    select(personalItem(saved, models[index]))
  }
  if (changed) await changeKey(scope, previous, null)
}
async function deleteProvider(scope, provider) {
  if (scope !== sessionScope()) return
  const next = providers.value.filter((p) => p.id !== provider.id)
  await changeKey(scope, provider, null)
  if (!setItem(providersKey(scope), next)) throw Error('模型目录未更新。')
  if (scope === sessionScope()) providers.value = next
  // Keep the missing choice until the author explicitly picks a new destination.
}

// Community drafts require the server's scope and publication checks.
export function useWritingModels(personal = true) {
  const chosen = personal
    ? choice
    : computed(
        () => publicChoice.value || (!choice.value?.id.startsWith('personal:') ? choice.value : undefined),
      )
  const catalog = shallowRef()
  const service = computed(() => catalog.value?.models || [])
  const mine = computed(() =>
    personal ? providers.value.flatMap((p) => p.models.map((m) => personalItem(p, m))) : [],
  )
  const list = computed(() => [...mine.value, ...service.value])
  const menu = useAssistantModelMenu(apiModelSource, service, sessionScope)
  const visible = computed(() => [...mine.value.filter((m) => m.favorite), ...menu.visible.value])
  const selected = computed(() =>
    chosen.value
      ? list.value.find((item) => item.id === chosen.value.id && item.model === chosen.value.model)
      : service.value[0],
  )
  const quota = computed(() => {
    const item = selected.value
    if (item?.personal) {
      const model = { ...item, remaining: Infinity }
      return { ...model, vision: item.vision ? model : null }
    }
    if (!me.value || !catalog.value?.authenticated) return null
    return { ...item, vision: catalog.value.vision }
  })
  function load(data, carry) {
    catalog.value = data && { ...data, authenticated: Boolean(me.value) }
    if (
      carry &&
      !carry.id.startsWith('personal:') &&
      service.value.some((m) => m.id === carry.id && m.model === carry.model)
    )
      select(carry, personal)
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
    select: (item) => select(item, personal),
    debit,
    providers,
    personal,
    saveProvider,
    deleteProvider,
  }
}
