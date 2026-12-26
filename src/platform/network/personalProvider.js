import { normalizeRequestModelConfig } from '@pinax/core/agent/requestModelConfig'
import { isNativePlatform } from '../runtime.js'

export const messagesApi = 'anthropic-messages'
export const chatApi = 'openai-completions'
export const memoryOnly = !isNativePlatform()
const keys = new Map()

// Keep provider paths (including a gateway prefix). Only strip a known endpoint.
export function providerUrls({ baseUrl, api, exact }) {
  let url
  try {
    url = new URL(baseUrl.trim())
  } catch {
    throw Error('请输入完整的 HTTPS 地址。')
  }
  if (url.protocol !== 'https:' || url.username || url.password || /[?#]/.test(url.href))
    throw Error('请使用 HTTPS 地址，去掉账号、密钥、查询参数和锚点。')
  const messages = api === messagesApi
  const path = url.pathname.replace(/\/+$/, '')
  if (messages ? /\/chat\/completions$/i.test(path) : /\/messages$/i.test(path))
    throw Error('请求路径与所选协议不符。')
  if (exact) {
    const known = messages ? /\/messages$/i : /\/chat\/completions$/i
    return { text: url.href, models: known.test(path) ? url.origin + path.replace(known, '/models') : null }
  }
  let root = path.replace(/\/(?:chat\/completions|messages)$/i, '')
  if ((messages && !/\/v\d+$/i.test(root)) || (!messages && !path && url.hostname !== 'api.deepseek.com'))
    root += '/v1'
  const base = url.origin + root
  return { text: base + (messages ? '/messages' : '/chat/completions'), models: base + '/models' }
}

export function modelConfig(provider, item, key) {
  const config = normalizeRequestModelConfig({
    provider: provider.id,
    api: provider.api,
    model: item.model,
    apiKey: key,
    baseUrl: providerUrls(provider).text,
    contextWindow: item.contextWindow,
    maxOutputTokens: item.maxOutputTokens,
  })
  if (!config) throw Error('请填写个人 API Key。')
  return config
}

// A saved key is valid for just one account, provider, protocol and destination.
// The URL binding also protects against edits to the non-secret catalogue.
function slot(scope, p) {
  return JSON.stringify(['pinix.provider', scope, p.id, p.api, providerUrls(p).text])
}
export async function readKey(scope, provider) {
  const id = slot(scope, provider)
  if (memoryOnly) return keys.get(id)
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage')
  return SecureStorage.getItem(id)
}
export async function changeKey(scope, provider, key) {
  const id = slot(scope, provider)
  if (memoryOnly) {
    if (key) keys.set(id, key)
    else keys.delete(id)
    return
  }
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage')
  if (key) await SecureStorage.setItem(id, key)
  else await SecureStorage.removeItem(id)
}
export function forgetPageKeys() {
  keys.clear()
}
