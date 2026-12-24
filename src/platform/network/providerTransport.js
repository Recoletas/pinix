import { registerPlugin } from '@capacitor/core'
import { currentPlatform } from '../runtime.js'

const native = currentPlatform() === 'android' && registerPlugin('PinixModelConnection')

function check(status) {
  if (status >= 200 && status < 300) return
  const reason = {
    400: '请核对协议、模型 ID 和支持的功能。',
    401: '密钥未通过验证，请重新填写。',
    402: '供应商额度不足，请检查套餐。',
    403: '当前密钥没有访问权限。',
    404: '地址或模型不存在，请核对请求路径。',
    429: '请求过于频繁或超出额度，请稍后重试。',
  }[status]
  throw Error('接口返回 ' + status + '。' + (reason || '请检查供应商地址或服务状态。'))
}

function android(data, signal, consume) {
  const id = crypto.randomUUID()
  return new Promise((resolve, reject) => {
    let done = false
    function finish(error) {
      if (done) return
      done = true
      signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    function abort() {
      void native.cancel({ id })
      finish(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    void native
      .request({ ...data, id }, (packet, failure) => {
        if (done) return
        try {
          if (failure || packet.failure) {
            const message = { TLS: '无法验证接口的安全连接。', TIMEOUT: '供应商响应超时。' }[packet?.failure]
            throw Error(message || '无法连接供应商，请检查网络和地址。')
          }
          if (packet.part != null) return consume(packet.part, packet.stream)
          check(packet.status)
          finish()
        } catch (e) {
          if (packet?.part != null) void native.cancel({ id })
          finish(e)
        }
      })
      .catch(() => finish(Error('无法启动模型连接。')))
  })
}

export async function providerRequest(url, key, messages, payload, signal, consume) {
  signal.throwIfAborted()
  if (!key || /[\r\n]/u.test(key)) throw Error('请重新输入 API Key。')
  const body = payload && JSON.stringify(payload)
  if (native) return android({ url, key, messages, body }, signal, consume)
  // MiniMax's Messages endpoint accepts Bearer and advertises it on OPTIONS.
  // Do not send Anthropic-specific browser headers to that endpoint.
  const minimax = ['api.minimaxi.com', 'api.minimax.io'].includes(new URL(url).hostname)
  const headers =
    messages && !minimax
      ? {
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        }
      : { Authorization: 'Bearer ' + key }
  if (body) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(url, {
      signal,
      method: body ? 'POST' : 'GET',
      headers,
      body,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
  } catch {
    signal.throwIfAborted()
    throw Error('网页无法连接接口。请检查网络、地址和跨域权限，或在 Android 版连接。')
  }
  check(response.status)
  if (!response.body) throw Error('接口没有返回内容。')
  const stream = response.headers.get('Content-Type')?.includes('text/event-stream')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  try {
    while (true) {
      const { value, done } = await reader.read()
      const text = decoder.decode(value, { stream: !done })
      if (text) consume(text, stream)
      if (done) break
    }
  } catch (error) {
    void reader.cancel().catch(() => {})
    signal.throwIfAborted()
    throw error
  } finally {
    reader.releaseLock()
  }
}
