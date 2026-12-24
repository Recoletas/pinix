import { computed, ref, shallowReactive } from 'vue'

// Waiting belongs to the request target and survives an editor remount.
const tasks = shallowReactive(new Map())
const now = ref(Date.now())
let timer = null

export function useComicImageWait(scope) {
  const current = computed(() => tasks.get(scope()) || null)
  const elapsed = computed(() => current.value
    ? Math.max(0, Math.floor((now.value - current.value.startedAt) / 1000))
    : 0)

  function start(key = scope()) {
    if (tasks.has(key)) throw new Error('这个画面正在生成，请等待当前请求结束。')
    const controller = new AbortController()
    const task = {
      key,
      startedAt: Date.now(),
      sent: false,
      controller,
      fetch: (url, options = {}) => {
        if (controller.signal.aborted && !task.sent) {
          const error = new Error('已在发送前停止等待。')
          error.generationOutcome = 'known-failed'
          throw error
        }
        task.sent = true
        return globalThis.fetch(url, { ...options, signal: controller.signal })
      }
    }
    now.value = task.startedAt
    tasks.set(key, task)
    timer ||= setInterval(() => { now.value = Date.now() }, 1000)
    return task
  }

  function finish(task) {
    if (tasks.get(task.key) === task) tasks.delete(task.key)
    if (!tasks.size) {
      clearInterval(timer)
      timer = null
    }
  }

  function stop() {
    current.value?.controller.abort()
  }

  return { current, elapsed, start, finish, stop }
}
