import { normalizeRequestModelConfig } from '@pinax/core/agent/requestModelConfig'
import { ASSISTANT_WRITING_METHODS } from '@pinax/core/agent/assistantWritingMethods'
import { readCompletionStream } from '../../shared/pinaxCompletionStream.js'
import { z } from 'zod'
import { env, check } from './database.mjs'
import { availableModels } from './visualModels.mjs'
import { bookToolsFor, lastBookStep } from '../bookTools.mjs'
import { collect, requestBody, usageOf } from '../modelProtocol.mjs'

// URLs and secrets belong to the operator. Phones can only select a published profile.
const localHost = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
function endpoint(value) {
  const url = new URL(value)
  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost(url))) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw Error('请配置 HTTPS 或本机模型地址，不要在地址中放入凭据。')
  return url
}
const runtime = env.PINIX_PINAX_ENDPOINT && endpoint(env.PINIX_PINAX_ENDPOINT)
const byok = env.PINIX_ALLOW_BYOK !== 'false'
const profile = z.strictObject({
  tools: z.boolean().optional(),
  id: z.string().regex(/^[a-z0-9_-]{1,64}$/u),
  name: z.string().trim().min(1).max(80).optional(),
  provider: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,80}$/u)
    .default('openai'),
  model: z.string().trim().min(1).max(200),
  apiUrl: z.string().min(1),
  api: z.enum(['openai-completions', 'anthropic-messages']).default('openai-completions'),
  apiKeyEnv: z
    .string()
    .regex(/^PINIX_(?:[A-Z0-9_]+_)?API_KEY$/u)
    .optional(),
  personal: z.boolean().default(true),
})
const profiles = new Map()
const methods = ASSISTANT_WRITING_METHODS.map(({ label, description }) => ({ label, description }))
function publish(config) {
  const item = profile.parse(config)
  if (profiles.has(item.id)) throw Error('重复的写作模型编号 ' + item.id)
  const url = endpoint(item.apiUrl)
  const personal = byok && item.personal
  const token = item.apiKeyEnv && env[item.apiKeyEnv]
  if (!personal && !token) return
  if (item.api === 'anthropic-messages' && !runtime)
    throw Error('Anthropic 协议需要配置 PINIX_PINAX_ENDPOINT。')
  const baseUrl = url.href.replace(/\/(?:chat\/completions|messages)\/?$/u, '').replace(/\/+$/u, '')
  profiles.set(item.id, { ...item, url, baseUrl, token, personal })
}
if (env.PINIX_MODEL && env.PINIX_API_URL)
  publish({
    id: 'default',
    model: env.PINIX_MODEL,
    name: env.PINIX_MODEL_NAME || undefined,
    apiUrl: env.PINIX_API_URL,
    apiKeyEnv: 'PINIX_API_KEY',
  })
if (env.PINIX_VISION_AS_TEXT === 'true' && availableModels().vision)
  publish({
    id: 'vision',
    model: env.PINIX_VISION_MODEL,
    name: env.PINIX_VISION_MODEL_NAME || undefined,
    apiUrl: env.PINIX_VISION_API_URL,
    apiKeyEnv: 'PINIX_VISION_API_KEY',
    personal: false,
  })
for (const item of z.array(profile).parse(JSON.parse(env.PINIX_TEXT_PROFILES || '[]'))) publish(item)

const daily = z.coerce.number().int().nonnegative()
export const freeLimit = daily.parse(env.PINIX_FREE_TRIALS || 3)
export const maxAttempts = daily.parse(env.PINIX_DAILY_TRIALS || 20)
export function allowance(usage, item) {
  const left = Math.max(0, maxAttempts - (usage?.attempts || 0))
  const free = item?.token ? Math.min(left, Math.max(0, freeLimit - (usage?.free_calls || 0))) : 0
  return { remaining: item?.personal ? left : free, free }
}
export function modelLimits(usage) {
  return Object.fromEntries(Array.from(profiles, ([id, item]) => [id, allowance(usage, item)]))
}
export function writingCatalog(usage) {
  const models = Array.from(profiles.values(), (item) => ({
    id: item.id,
    name: item.name || item.model,
    model: item.model,
    local: localHost(item.url),
    tools: item.tools ?? (!runtime || localHost(item.url)),
    byok: item.personal,
    provider: item.personal ? item.url.origin : item.url.hostname,
    ...allowance(usage, item),
  }))
  const { drawing, vision } = availableModels(usage)
  const media = (service, name) =>
    service && { model: service.model, name: name || service.model, remaining: service.remaining }
  const primary = models[0]
  return {
    models,
    methods,
    ...(primary || { model: '', provider: '', byok: false, remaining: 0, free: 0 }),
    vision: media(vision, env.PINIX_VISION_MODEL_NAME),
    drawing: media(drawing, env.PINIX_IMAGE_MODEL_NAME),
  }
}
export function publicCatalog() {
  const { models, vision, drawing } = writingCatalog()
  return {
    models: models.map(({ id, name, model, local }) => ({ id, name, model, local })),
    methods,
    vision: vision && { model: vision.model, name: vision.name },
    drawing: drawing && { model: drawing.model, name: drawing.name },
  }
}

export function selectWritingModel(input) {
  const selected = profiles.get(input.modelId || 'default')
  check(profiles.size, '尚未配置写作模型。', 503)
  // Older revision clients omit both fields. Never treat an obsolete choice as the new default.
  check(
    selected && (input.model === selected.model || (!input.modelId && !input.model)),
    '模型已变更，请重新选择。',
    409,
  )
  check(!input.key || selected.personal, '这个模型不接受个人密钥。', 422)
  const apiKey = input.key || selected.token
  check(apiKey, '请填写本次使用的 API 密钥。', 422)
  const config = normalizeRequestModelConfig({ ...selected, apiKey })
  check(config, '请选择具体的写作模型。', 422)
  return { selected, config: { id: selected.id, ...config } }
}

export async function modelHealth({ signal }) {
  if (!runtime) return { ok: profiles.size > 0, requestModels: true }
  const result = await fetch(new URL('/healthz', runtime), { redirect: 'error', signal }).catch((error) => {
    if (signal.aborted) throw error
    check(false, '连接不到 Pinax 模型服务，请检查电脑上的服务是否已启动。', 503)
  })
  const status = result.ok && (await result.json())
  check(status?.ok && status.requestModels, '当前 Pinax 服务不支持单次指定模型，请更新服务。', 503)
  return status
}

// The kit completion endpoint is text-only. Structured tool turns use the
// operator's published API, with explicit opt-in for non-local kit profiles.
async function toolStep(selected, config, input, signal, messages, answerOnly) {
  check(
    selected.tools ?? (!runtime || localHost(selected.url)),
    '此服务只提供文字回复，请改用手动引用。',
    422,
  )
  const anthropic = selected.api === 'anthropic-messages'
  const body = requestBody(config, [...messages, ...input.lookup], {
    anthropic,
    stream: false,
    tools: bookToolsFor(input.lookup),
    answerOnly: answerOnly || lastBookStep(input.lookup),
    maxOutput: 1200,
  })
  const response = await fetch(selected.url, {
    method: 'POST',
    signal,
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      ...(anthropic
        ? { 'anthropic-version': '2023-06-01', 'x-api-key': config.apiKey }
        : { Authorization: 'Bearer ' + config.apiKey }),
    },
    body: JSON.stringify(body),
  })
  check(response.ok, '本次工具请求未完成，请核对模型是否支持工具调用。', 502)
  const collector = collect(anthropic)
  collector.accept(await response.json())
  const result = collector.finish()
  return { ...result, tokens: result.usage?.totalTokens }
}

export async function completeText({ selected, config, input, signal, messages, onDelta, answerOnly }) {
  // The desktop kernel would otherwise use its global model, which can be a paid provider.
  check(config?.model === selected.model, '本次未指定所选模型。', 409)
  if (input.lookup) return toolStep(selected, config, input, signal, messages, answerOnly)
  const temperature = {
    check: 0,
    continue: input.kind === 'manuscript' && input.after ? 0.4 : 0.8,
    story: 0.82,
  }[input.mode] ?? 0.35
  const stream = runtime && onDelta
  const destination = runtime
    ? new URL('/v1/pinax/complete' + (stream ? '/stream' : ''), runtime)
    : selected.url
  const headers = { 'Content-Type': 'application/json' }
  if (!runtime) headers.Authorization = 'Bearer ' + config.apiKey
  const maxTokens = input.mode === 'shots' ? 2000 : 1200
  const body = runtime
    ? { modelConfig: config, messages, maxTokens, temperature }
    : { model: config.model, messages, max_tokens: maxTokens, temperature }
  const response = await fetch(destination, {
    method: 'POST',
    redirect: 'error',
    signal,
    headers,
    body: JSON.stringify(body),
  })
  check(
    response.ok,
    response.status === 402
      ? '模型余额不足。'
      : response.status === 401
        ? '模型密钥无效。'
        : '所选模型暂时不可用。',
    502,
  )
  const result = stream ? await readCompletionStream(response.body, onDelta) : await response.json()
  if (runtime) check(result.model === config.provider + '.' + config.model, '模型回执与所选模型不一致。', 502)
  const choice = result.choices?.[0]
  const text = runtime ? result.content : choice?.message?.content
  const reason = runtime ? result.finishReason : choice?.finish_reason
  check(
    (!runtime || result.ok) &&
      typeof text === 'string' &&
      text.trim() &&
      text.length <= 12000 &&
      !['length', 'max_tokens', 'error', 'aborted'].includes(reason),
    input.mode === 'story' ? '故事没有写完，可缩短要求后再试。' : '模型回复不完整，原文保持不变。',
    502,
  )
  const usage = runtime ? result.usage : usageOf(result.usage, false)
  return { text, usage, tokens: usage?.totalTokens || null }
}
