<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ text: { type: String, required: true } })
const line = ref()

// Let the browser break the actual Chinese type, including closing punctuation.
// Shorten from the beginning so the word at the caret always survives.
watch(
  [line, () => props.text],
  ([el, text], _, cleanup) => {
    if (!el) return
    const chars = Array.from(text)
    function fit() {
      const lineHeight = parseFloat(getComputedStyle(el).lineHeight)
      const height = 3 * lineHeight + 1
      let low = 0,
        high = chars.length
      const render = (n) => {
        el.textContent = n ? '…' + chars.slice(n).join('') : text
      }
      render(0)
      if (el.offsetHeight <= height + lineHeight) return
      while (low < high) {
        const mid = (low + high) >> 1
        render(mid)
        if (el.offsetHeight <= height) high = mid
        else low = mid + 1
      }
      const pause = chars.slice(low, low + 7).findIndex((c) => '，；、：'.includes(c))
      render(pause < 0 ? low : low + pause + 1)
    }
    let width = 0
    const resize = new ResizeObserver(() => {
      if (width === el.offsetWidth) return
      width = el.offsetWidth
      fit()
    })
    resize.observe(el)
    document.fonts.addEventListener('loadingdone', fit)
    fit()
    cleanup(() => {
      resize.disconnect()
      document.fonts.removeEventListener('loadingdone', fit)
    })
  },
  { flush: 'post' },
)
</script>
<template>
  <p ref="line" :aria-label="text"></p>
</template>
<style scoped>
p {
  text-wrap: balance;
}
</style>
