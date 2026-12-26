import { readCompletionStream } from '../../../shared/pinaxCompletionStream'

export async function communityRequest({ origin, guest, browserId, temporary, token, path, body, signal, keepalive, onDelta }) {
  const headers = { 'X-Pinix-Guest': guest }
  if (onDelta) headers.Accept = 'text/event-stream'
  if (browserId) headers['X-Pinix-Browser'] = browserId
  if (temporary) headers['X-Pinix-Temporary'] = temporary
  if (token) headers.Authorization = 'Bearer ' + token
  const init = {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    signal: signal || (keepalive ? undefined : AbortSignal.timeout(30000)),
    keepalive,
    credentials: browserId ? 'same-origin' : 'omit',
    redirect: 'error',
    cache: 'no-store',
  }
  if (body !== undefined) {
    if (body instanceof Blob) {
      init.body = body
      headers['Content-Type'] = body.type
    } else {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
  }
  const result = await fetch(origin + '/api/community' + path, init).catch((cause) => {
    if (cause.name !== 'TypeError') throw cause
    throw Error('无法连接社区，请检查网络后重试。', { cause })
  })
  if (result.ok && onDelta && result.headers.get('content-type')?.includes('text/event-stream')) {
    const { content, ...receipt } = await readCompletionStream(result.body, onDelta)
    return { ...receipt, text: content.trim() }
  }
  if (result.ok && path.startsWith('/private/') && result.headers.get('content-type') === 'application/octet-stream')
    return result.blob()
  if (!result.headers.get('content-type')?.includes('application/json'))
    throw Error('未连接到 Pinix 社区服务。')
  const value = await result.json()
  if (!result.ok) {
    throw Object.assign(Error(value.error || '请求未完成'), { status: result.status })
  }
  return value
}
