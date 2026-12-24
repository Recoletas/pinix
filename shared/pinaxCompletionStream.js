// Adapted from Pinax server/services/kitModelGateway.js (forwardCompleteStream).
// The phone has a read-only, text-only completion. Only a matching terminal
// receipt makes the streamed text eligible for history or adoption.
export async function readCompletionStream(body, onDelta) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let streamedText = ''
  let result
  function consume(raw) {
    const data = raw
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
    if (!data || data === '[DONE]') return
    const event = JSON.parse(data)
    if (event.error || result) {
      const message = event.reason === 'timeout' ? '模型响应超时，请缩短要求后重试。'
        : event.reason === 'length' ? '回复达到长度上限，请缩短要求后重试。'
        : '生成未完成，请重试。'
      throw Object.assign(Error(message), { status: 502, reason: event.reason })
    }
    if (event.type === 'complete') {
      result = event.result
      if (['length', 'max_tokens'].includes(result?.finishReason))
        throw Object.assign(Error('回复达到长度上限。'), { status: 502, reason: 'length' })
      if (
        !result?.ok ||
        result.content !== streamedText ||
        !streamedText.trim() ||
        result.toolCalls?.length ||
        !result.finishReason ||
        ['aborted', 'error'].includes(result.finishReason)
      )
        throw Error('未收到完整回复。')
    } else if (typeof event.content === 'string' && event.content) {
      if (streamedText.length + event.content.length > 12000) throw Error('回复超出长度限制。')
      streamedText += event.content
      onDelta(event.content)
    }
  }
  try {
    for (;;) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop()
      for (const frame of frames) consume(frame)
      if (done) break
    }
    if (buffer.trim()) consume(buffer)
    if (!result) throw Error('回复中断，请重试。')
    return result
  } catch (error) {
    await reader.cancel()
    if (error instanceof SyntaxError) throw Error('回复格式不完整，请重试。')
    throw error
  } finally {
    reader.releaseLock()
  }
}
