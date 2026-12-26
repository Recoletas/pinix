import { normalizeRequestModelConfig } from '@pinax/core/agent/requestModelConfig'
import { isNativePlatform } from '../runtime.js'

export const messagesApi = 'anthropic-messages'
export const chatApi = 'openai-completions'
export const browserKeys = !isNativePlatform()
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

export const storyOutputLimit = (model) => model?.maxOutputTokens || 1200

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
const catalogue = (scope) => 'pinix.providers:' + scope
export const providersKey = catalogue
export function activeIn(scope, p) {
  const rows = JSON.parse(localStorage.getItem(catalogue(scope)) || '[]')
  const current = rows.find((r) => r.id === p.id)
  return !!current && current.authorization === p.authorization && slot(scope, current) === slot(scope, p)
}
export async function readKey(scope, provider) {
  const id = slot(scope, provider)
  if (browserKeys) {
    if (!activeIn(scope, provider)) return
    if (!provider.remember) {
      const entry = keys.get(id)
      return entry?.authorization === provider.authorization ? entry?.secret : undefined
    }
    try {
      const { reveal } = await import('./browserSecret')
      const secret = await reveal(id, provider.authorization)
      return activeIn(scope, provider) ? secret : undefined
    } catch {
      throw Error('无法读取已保存的密钥，请重新填写或忘记密钥。')
    }
  }
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage')
  return SecureStorage.getItem(id)
}
export async function changeKey(scope, previous, next, secret, publish) {
  const before = previous && slot(scope, previous)
  const after = next && slot(scope, next)
  if (browserKeys) {
    if (previous?.remember || next?.remember) {
      try {
        const { replaceSecret } = await import('./browserSecret')
        await replaceSecret(
          previous?.remember && { id: before, authorization: previous.authorization },
          next?.remember && { id: after, authorization: next.authorization, secret },
          publish,
        )
      } catch {
        throw Error(
          next?.remember
            ? '密钥未保存，请检查浏览器存储或关闭记住。'
            : '密钥未清除，请检查浏览器存储后重试。',
        )
      }
    } else publish()
    keys.delete(before)
    if (secret && !next.remember) keys.set(after, { secret, authorization: next.authorization })
    return
  }
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage')
  const old = before && (await SecureStorage.getItem(before))
  if (secret) await SecureStorage.setItem(after, secret)
  try {
    if (before && (!secret || before !== after)) await SecureStorage.removeItem(before)
    publish()
  } catch (error) {
    if (secret) await SecureStorage.removeItem(after)
    if (old) await SecureStorage.setItem(before, old)
    throw error
  }
}
export function forgetPageKeys(scope, current) {
  if (!current) return keys.clear()
  const valid = new Map(current.map((p) => [slot(scope, p), p.authorization]))
  for (const [id, entry] of keys) {
    if (!valid.has(id) || valid.get(id) !== entry.authorization) keys.delete(id)
  }
}
