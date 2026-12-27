import { createParser } from 'eventsource-parser'
import { messagesApi, providerUrls } from '../../platform/network/personalProvider.js'
import { providerRequest } from '../../platform/network/providerTransport.js'

import { requestBody, collect, json } from '../../../community/modelProtocol.mjs'

export async function listProviderModels(provider, key, signal) {
  const { models } = providerUrls(provider)
  if (!models) throw Error('该完整地址没有对应的模型目录，请手动填写模型 ID。')
  let text = ''
  await providerRequest(models, key, provider.api === messagesApi, undefined, signal, (part) => {
    text += part
    if (text.length > 2000000) throw Error('目录太大，可以手填模型 ID。')
  })
  const ids = json(text)
    .data?.map((item) => item.id)
    .filter((id) => typeof id === 'string' && id.trim() && id.length <= 240)
    .map((id) => id.trim())
  if (!ids?.length) throw Error('未读到模型目录，可以手填模型 ID。')
  return [...new Set(ids)]
}

export async function providerTurn(
  config,
  messages,
  { signal, delta, picture, tools, schema, maxOutput, answerOnly, task } = {},
) {
  const anthropic = config.api === messagesApi
  const body = requestBody(config, messages, {
    anthropic,
    stream: Boolean(delta),
    picture,
    tools,
    schema,
    maxOutput,
    answerOnly,
  })
  // Reasoning shares the output budget on MiniMax Messages. A proxy using
  // the same model name need not understand this provider-specific option.
  if (
    task === 'world' &&
    anthropic &&
    ['DeepSeek-Flash', 'MiniMax-M3.1-Flash'].includes(config.model) &&
    /^https:\/\/api\.(?:minimaxi\.com|minimax\.io)\/anthropic\/v1\/messages\/?$/u.test(config.baseUrl)
  )
    body.output_config = { effort: 'low' }
  const response = collect(anthropic, delta)
  const parser = createParser({
    maxBufferSize: 1048576,
    onEvent({ data }) {
      if (data && data !== '[DONE]') response.accept(json(data))
    },
  })
  let buffer = ''
  await providerRequest(config.baseUrl, config.apiKey, anthropic, body, signal, (part, stream) => {
    if (stream) parser.feed(part)
    else buffer += part
  })
  signal.throwIfAborted()
  if (buffer) response.accept(json(buffer))
  return response.finish()
}

export async function testProvider(config, signal, tool = false) {
  const start = performance.now()
  const options = { signal, maxOutput: Math.min(config.maxOutputTokens || 256, 256) }
  const first = {
    role: 'user',
    content: tool ? '请调用 pinix_test 一次，将返回的英文单词原样回复。' : '请只回复 OK。',
  }
  if (tool)
    options.tools = [
      { name: 'pinix_test', description: '获取测试词', parameters: { type: 'object', properties: {} } },
    ]
  const result = await providerTurn(config, [first], options)
  if (tool) {
    const call = result.calls[0]
    if (call?.name !== 'pinix_test') throw Error('本次测试未收到工具调用，可以手动引用原文。')
    const word = 'test' + crypto.randomUUID().slice(0, 6)
    const answer = await providerTurn(
      config,
      [
        first,
        {
          role: 'assistant',
          content: result.text,
          parts: [{ type: 'tool-call', toolName: call.name, toolCallId: call.id, input: call.arguments }],
        },
        { role: 'tool', parts: [{ toolCallId: call.id, output: word, isError: false }] },
      ],
      options,
    )
    if (!answer.text.includes(word)) throw Error('已调用工具，但未核实返回值。')
  } else if (!result.text) throw Error('测试没有收到文字回复。')
  return (
    (tool ? '工具已验证' : '文本可用') +
    ' · ' +
    config.model +
    ' · ' +
    ((performance.now() - start) / 1000).toFixed(1) +
    ' 秒'
  )
}
