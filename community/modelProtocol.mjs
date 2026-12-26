export function json(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw Error('接口返回的内容不完整，请核对协议与地址。')
  }
}

// Translate only at the network boundary. A tool result stays attached to its
// original call id, even if several tools were requested in the same step.
function conversation(input, anthropic, picture) {
  const items = []
  for (const msg of input) {
    if (msg.role === 'tool') {
      const part = msg.parts[0]
      if (anthropic) {
        const result = {
          type: 'tool_result',
          tool_use_id: part.toolCallId,
          content: part.output,
          is_error: part.isError,
        }
        if (items.at(-1)?.role === 'user') items.at(-1).content.push(result)
        else items.push({ role: 'user', content: [result] })
      } else items.push({ role: 'tool', tool_call_id: part.toolCallId, content: part.output })
      continue
    }
    const { role, content } = msg
    const calls = msg.parts?.filter((p) => p.type === 'tool-call')
    if (calls?.length) {
      const blocks = calls.map((c) =>
        anthropic
          ? { type: 'tool_use', id: c.toolCallId, name: c.toolName, input: c.input }
          : {
              type: 'function',
              id: c.toolCallId,
              function: { name: c.toolName, arguments: JSON.stringify(c.input) },
            },
      )
      if (anthropic)
        items.push({ role, content: [...(content ? [{ type: 'text', text: content }] : []), ...blocks] })
      else items.push({ role, content: content || null, tool_calls: blocks })
    } else items.push({ role, content })
  }
  if (picture) {
    const item = items.findLast((m) => m.role === 'user' && typeof m.content === 'string')
    item.content = [
      { type: 'text', text: item.content },
      anthropic
        ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: picture } }
        : { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + picture } },
    ]
  }
  return items
}

export function usageOf(usage, anthropic) {
  if (!usage) return
  const cached = anthropic
    ? usage.cache_read_input_tokens
    : (usage.prompt_tokens_details?.cached_tokens ?? usage.prompt_cache_hit_tokens)
  const inputTokens =
    anthropic && usage.input_tokens != null
      ? usage.input_tokens + (cached || 0) + (usage.cache_creation_input_tokens || 0)
      : usage.prompt_tokens
  const outputTokens = anthropic ? usage.output_tokens : usage.completion_tokens
  return {
    inputTokens,
    outputTokens,
    cached,
    totalTokens:
      usage.total_tokens ??
      (inputTokens != null && outputTokens != null ? inputTokens + outputTokens : undefined),
  }
}

export function collect(anthropic, delta) {
  const calls = new Map()
  let text = '',
    usage,
    stopped = false,
    clipped = false,
    refused = false,
    finishReason,
    reportedModel
  function accept(value) {
    if (value.error || value.type === 'error') throw Error('供应商未完成请求，请核对账号、模型和额度。')
    const body = value.message || value
    if (body.usage) usage = { ...usage, ...body.usage }
    if (body.model) reportedModel = body.model
    const choice = value.choices?.[0]
    const message = choice?.delta || choice?.message
    const reason = choice?.finish_reason || value.delta?.stop_reason || value.stop_reason
    if (reason) finishReason = reason
    if (message?.refusal || reason === 'refusal' || reason === 'content_filter' || value.choices?.length > 1)
      refused = true
    if (reason === 'length' || reason === 'max_tokens') clipped = true
    if (
      value.type === 'message_stop' ||
      choice?.finish_reason ||
      value.type === 'message' ||
      value.stop_reason
    )
      stopped = true
    function append(chunk) {
      if (!chunk) return
      text += chunk
      delta?.(chunk)
    }
    if (anthropic) {
      if (value.delta?.type === 'text_delta') append(value.delta.text)
      if (value.delta?.type === 'input_json_delta') {
        const call = calls.get(value.index)
        if (call) call.raw += value.delta.partial_json
      }
      for (const [i, block] of (value.content_block
        ? [value.content_block]
        : value.content || []
      ).entries()) {
        if (block.type === 'text') append(block.text)
        if (block.type === 'tool_use')
          calls.set(value.index ?? i, { id: block.id, name: block.name, raw: '', input: block.input })
      }
    } else {
      append(message?.content)
      for (const [i, part] of (message?.tool_calls || []).entries()) {
        const index = part.index ?? i
        const call = calls.get(index) || { raw: '', name: '', id: '' }
        call.id = part.id || call.id
        call.name += part.function?.name || ''
        call.raw += part.function?.arguments || ''
        calls.set(index, call)
      }
    }
  }
  function result() {
    if (refused) throw Error('模型没有返回可用的单一结果。')
    if (clipped) throw Error('回复超过模型输出上限，请缩小选段或调整最大输出。')
    if (!stopped) throw Error('回复中断，未收到完整结果。')
    return {
      text: text.trim(),
      finishReason,
      model: reportedModel,
      usage: usageOf(usage, anthropic),
      calls: [...calls.values()].map((c) => ({
        id: c.id,
        name: c.name,
        arguments: c.raw ? json(c.raw) : c.input || {},
      })),
    }
  }
  function finish() {
    try {
      return result()
    } catch (error) {
      error.usage = usageOf(usage, anthropic)
      throw error
    }
  }
  return { accept, finish }
}

export function requestBody(config, messages, { anthropic, stream, picture, tools, schema, maxOutput, answerOnly }) {
  const system = messages[0].role === 'system' ? messages[0].content : ''
  const body = {
    model: config.model,
    messages: conversation(anthropic && system ? messages.slice(1) : messages, anthropic, picture),
    max_tokens: maxOutput || config.maxOutputTokens || 2048,
    stream,
  }
  if (anthropic && system) body.system = system
  if (schema) {
    if (anthropic || tools?.length) throw Error('严格 JSON 需要独立的 Chat Completions 请求。')
    body.response_format = { type: 'json_schema', json_schema: schema }
  }
  if (!anthropic && stream) body.stream_options = { include_usage: true }
  if (tools?.length)
    body.tools = tools.map(({ name, description, parameters }) =>
      anthropic
        ? { name, description, input_schema: parameters }
        : { type: 'function', function: { name, description, parameters } },
    )
  // Keep the schema and call ids for prior results, reserving the last
  // permitted model request for the answer.
  if (body.tools && answerOnly) body.tool_choice = anthropic ? { type: 'none' } : 'none'
  return body
}
