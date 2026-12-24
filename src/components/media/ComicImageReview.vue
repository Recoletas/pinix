<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trapFocusWithin, useTransientLayer } from '../../composables/useTransientLayer'
import { getMediaAssetDataUrl } from '../../services/media/mediaAssetStore'
import { useThemeStore } from '../../stores/themeStore'

const props = defineProps({
  open: Boolean,
  images: { type: Array, default: () => [] },
  initialId: { type: String, default: '' },
  selectedId: { type: String, default: '' },
  canSelect: { type: Boolean, default: true },
  selectionError: { type: String, default: '' },
  title: { type: String, default: '画面候选' }
})
const emit = defineEmits(['update:open', 'select'])
const themeStore = useThemeStore()
const index = ref(0)
const imageUrl = ref('')
const error = ref('')
const closeButton = ref(null)
const dialog = ref(null)
const isOpen = computed(() => props.open)
const current = computed(() => props.images[index.value] || null)
let loadVersion = 0
let touchStart = null
const scale = ref(1)
const pan = ref({ x: 0, y: 0 })
const picture = ref(null)
const image = ref(null)
function resetZoom() {
  scale.value = 1
  pan.value = { x: 0, y: 0 }
  touchStart = null
}
function setZoom(value, x = 0, y = 0) {
  const area = picture.value
  const target = image.value
  if (!area || !target) return
  scale.value = Math.min(4, Math.max(1, value))
  const bound = (offset, limit) => Math.min(Math.max(limit, 0), Math.max(Math.min(-limit, 0), offset))
  pan.value = {
    x: bound(x, (target.clientWidth * scale.value - area.clientWidth) / 2),
    y: bound(y, (target.clientHeight * scale.value - area.clientHeight) / 2)
  }
}
function toggleZoom() {
  if (scale.value > 1) resetZoom()
  else setZoom(2)
}
function touchInfo(touches) {
  const [a, b = a] = touches
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }
}
function startTouch(event) {
  touchStart = { ...touchInfo(event.touches), scale: scale.value, pan: pan.value }
}
function moveTouch(event) {
  if (!touchStart || (!touchStart.distance && scale.value === 1)) return
  const next = touchInfo(event.touches)
  const ratio = touchStart.distance ? next.distance / touchStart.distance : 1
  setZoom(touchStart.scale * ratio, touchStart.pan.x * ratio + next.x - touchStart.x, touchStart.pan.y * ratio + next.y - touchStart.y)
}

function close() { emit('update:open', false) }
function move(delta) {
  index.value = Math.min(Math.max(index.value + delta, 0), props.images.length - 1)
}
function swipe(event) {
  const end = event.changedTouches[0]
  if (event.touches.length) { touchStart = null; return }
  if (touchStart && !touchStart.distance && scale.value === 1 && touchStart.scale === 1 && end) {
    const dx = end.clientX - touchStart.x
    const dy = end.clientY - touchStart.y
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1)
  }
  touchStart = null
}
function keydown(event) {
  trapFocusWithin(event, dialog.value)
  if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1) }
  if (event.key === 'ArrowRight') { event.preventDefault(); move(1) }
}
function nativeBack(event) {
  if (props.open) { event.preventDefault(); close() }
}

watch(() => props.open, (open) => {
  if (open) index.value = Math.max(0, props.images.findIndex(image => image.id === props.initialId))
})
watch([isOpen, current], async () => {
  resetZoom()
  const version = ++loadVersion
  imageUrl.value = ''
  error.value = ''
  if (!props.open || !current.value) return
  try {
    const data = current.value.data || await getMediaAssetDataUrl(current.value.id)
    if (version !== loadVersion) return
    imageUrl.value = data || ''
    if (!data) error.value = '这张图片暂时无法读取，请返回检查保存状态。'
  } catch {
    if (version === loadVersion) error.value = '图片读取失败，请稍后重试。'
  }
})
useTransientLayer({ id: 'comic-image-review', isOpen, onClose: close, initialFocus: () => closeButton.value })
onMounted(() => window.addEventListener('pinax:mobile-back', nativeBack))
onBeforeUnmount(() => window.removeEventListener('pinax:mobile-back', nativeBack))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="comic-review-backdrop" :style="{ zoom: 1 / themeStore.uiZoom }" @click.self="close">
      <section ref="dialog" class="comic-review" role="dialog" aria-modal="true" aria-label="漫画大图比较" @keydown="keydown">
        <header>
          <div><strong>{{ title }}</strong><span>候选 {{ index + 1 }} / {{ images.length }}</span></div>
          <button type="button" class="comic-review__zoom" :disabled="!imageUrl" @click="toggleZoom">{{ scale > 1 ? '还原' : '放大' }}</button>
          <button ref="closeButton" type="button" aria-label="关闭大图" @click="close">关闭</button>
        </header>
        <div ref="picture" class="comic-review__picture" @touchstart.passive="startTouch" @touchmove.prevent="moveTouch" @touchend="swipe" @touchcancel="touchStart = null" @dblclick="toggleZoom">
          <img v-if="imageUrl" ref="image" :style="{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + scale + ')' }" :src="imageUrl" :alt="`候选 ${index + 1}`" draggable="false" />
          <p v-else role="status">{{ error || '正在读取图片…' }}</p>
        </div>
        <footer>
          <p v-if="selectionError" role="alert">尚未保存：{{ selectionError }}。请重试选用。</p>
          <div class="comic-review__navigation">
            <button type="button" :disabled="index === 0" @click="move(-1)">上一张</button>
            <span>{{ current?.id === selectedId ? '当前选用' : '预览中，尚未选用' }}</span>
            <button type="button" :disabled="index >= images.length - 1" @click="move(1)">下一张</button>
          </div>
          <button v-if="canSelect" class="comic-review__use" type="button" :disabled="!imageUrl" @click="$emit('select', current.id)">使用这张</button>
          <button v-else type="button" class="comic-review__use" @click="close">返回编辑</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.comic-review-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--archive-ink) 45%, transparent);
}
.comic-review {
  width: min(960px, 100%);
  height: min(900px, 100%);
  display: flex;
  flex-direction: column;
  background: var(--archive-paper-soft, var(--bg-primary));
  color: var(--archive-ink, var(--text-primary));
}
header, footer { flex-shrink: 0; padding: 16px; }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
header > div { display: grid; gap: 4px; }
header span, .comic-review__navigation span { font-size: 13px; color: var(--archive-ink-soft); }
button { min-height: 44px; padding: 8px 14px; border: 1px solid var(--archive-paper-strong); border-radius: 6px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
button:disabled { opacity: 0.4; cursor: default; }
.comic-review__picture { flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; touch-action: none; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.comic-review__zoom { margin-left: auto; }
.comic-review__picture img { max-width: 100%; max-height: 100%; object-fit: contain; }
.comic-review__navigation { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
.comic-review__use { width: 100%; background: var(--accent); color: var(--accent-text, white); border-color: var(--accent); font-weight: 600; }
footer > p { font-size: 13px; color: var(--danger, var(--archive-ink)); }
@media (max-width: 980px) {
  .comic-review { height: 100%; padding-top: env(safe-area-inset-top, 0px); padding-bottom: env(safe-area-inset-bottom, 0px); }
  .comic-review__navigation span { text-align: center; font-size: 12px; }
  header, footer { padding: 10px 12px; gap: 6px; }
  header button { padding-inline: 10px; border-radius: 10px; }
  .comic-review__use { border-radius: 12px; }
}
@media (max-width: 980px) and (max-height: 500px) {
  footer { display: flex; align-items: center; gap: 12px; }
  .comic-review__navigation { flex: 1; margin: 0; }
  .comic-review__use { width: 30%; }
}
</style>
