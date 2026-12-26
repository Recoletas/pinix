<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref, inject, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ImagePreview } from 'vant'
const { pictures } = defineProps({ row: Object, pictures: Array, archive: Boolean })
const emit = defineEmits(['return', 'create', 'map'])
const preview = ref(false),
  imageIndex = ref(0)
const sheetPreview = inject('pinixSheetPreview', null)
watch(preview, (value) => {
  if (sheetPreview) sheetPreview.value = value
})
if (sheetPreview) watch(sheetPreview, (value) => {
  if (!value) preview.value = false
})
let launcher
const zoomed = computed(() => pictures.map((img) => img.src))
const legend = ref(true)
const currentImage = computed(() => pictures[imageIndex.value])
function toggleLegend() {
  legend.value = !legend.value
  return false
}
function zoom(i) {
  launcher = document.activeElement
  legend.value = true
  imageIndex.value = i
  preview.value = true
}
function intercept(e) {
  if (!preview.value || (e.type === 'keydown' && e.key !== 'Escape')) return
  e.preventDefault()
  e.stopImmediatePropagation()
  preview.value = false
}
async function choose(action) {
  const img = currentImage.value
  preview.value = false
  await nextTick()
  if (action === 'return') emit('return', img.after, img)
  else if (action === 'map') emit('map', img)
  else emit('create', img, action === 'draw')
}
defineExpose({ zoom, preview })
onMounted(() => {
  window.addEventListener('keydown', intercept, true)
  window.addEventListener('pinax:mobile-back', intercept, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', intercept, true)
  window.removeEventListener('pinax:mobile-back', intercept, true)
})
</script>
<template>
  <ImagePreview
    v-model:show="preview"
    :images="zoomed"
    :start-position="imageIndex"
    :overlay-style="{ background: '#08090b' }"
    :show-index="false"
    :before-close="toggleLegend"
    :loop="false"
    :close-on-popstate="false"
    @closed="launcher?.focus?.({preventScroll:true})"
    @change="imageIndex = $event"
  >
    <template #cover>
      <button class="close-photo" aria-label="关闭大图" @click="preview = false"><InkIcon name="x" /></button>
      <section v-if="legend && currentImage" class="photo-details">
        <p v-if="currentImage.caption">{{ currentImage.caption }}</p>
        <div class="row">
          {{ row.credit || row.author }} · {{ imageIndex + 1 }} / {{ zoomed.length }}
          <button v-if="currentImage.after != null || archive" @click="choose('return')">{{ currentImage.after != null ? '回到原句' : '回到本章' }} ›</button>
          <button v-if="archive && currentImage.place" @click="choose('map')">在地图看</button>
        </div>
        <div v-if="!archive" class="row">
          <button v-if="row.policy.fork" @click="choose('draw')"><InkIcon name="image" />为这里画一幅画</button>
          <button v-if="row.policy.fork" @click="choose('write')"><InkIcon name="note-pencil" />从这里写故事</button>
        </div>
      </section>
    </template>
  </ImagePreview>
</template>
<style scoped>
.close-photo,
.photo-details {
  position: fixed;
  right: 0;
  color: #fff;
  font: 14px/1.6 var(--font-interface);
}
.close-photo {
  top: calc(10px + var(--safe-top));
  right: 12px;
  width: 44px;
  border-radius: 50%;
  background: rgb(0 0 0 / 40%);
}
.photo-details {
  bottom: 0;
  left: 0;
  padding: 36px 20px calc(15px + var(--safe-bottom));
  background: linear-gradient(transparent, rgb(0 0 0 / 81%));
  overflow-wrap: anywhere;
}
.photo-details p {
  max-height: 22vh;
  overflow: auto;
  margin-bottom: 4px;
}
.photo-details .row {
  flex-wrap: wrap;
}
.photo-details div {
  opacity: 0.8;
  font-size: 13px;
}
.photo-details button {
  color: #fff;
  padding: 0;
  margin-top: 4px;
}
</style>
