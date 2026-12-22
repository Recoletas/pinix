import { onBeforeUnmount } from 'vue'

// Chromium's Android IME adapter brackets commitText with a new key pair.
// finishComposingText can instead end the last, still provisional edit before
// the WebView gets a resize, blur or pause. Do not infer intent from the script.
export function usePreedit() {
  let controller, candidate, waiting
  function stop() {
    controller?.abort()
    controller = null
    candidate = null
    waiting = false
  }
  function begin({ target }) {
    stop()
    controller = new AbortController()
    const capture = { signal: controller.signal, capture: true }
    // Some keyboards discard their candidates on pause but leave the WebView composing.
    const release = () => target.blur()
    window.addEventListener('pinix:pause', release, capture)
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) release()
      },
      capture,
    )
    target.addEventListener('keydown', () => (waiting = false), capture)
    target.addEventListener(
      'compositionupdate',
      (event) => {
        candidate = event.data
        waiting = false
      },
      capture,
    )
    target.addEventListener(
      'keyup',
      (event) => {
        waiting = event.isComposing && event.keyCode === 229 && event.key === 'Unidentified'
      },
      capture,
    )
  }
  function canceled({ data }) {
    const cancel = data === '' || (waiting && candidate === data)
    stop()
    return cancel
  }
  onBeforeUnmount(stop)
  return { begin, canceled }
}
