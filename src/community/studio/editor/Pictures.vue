<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { inject, onBeforeUnmount, ref, watch } from 'vue'
import { ImagePreview, showConfirmDialog } from 'vant'
import { library } from '../../../services/writing/privateLibrary'
import { preparePhoto } from '../../../services/writing/privatePictures'
import { pickedImage } from '../../shell/runtime/media'

const props = defineProps({
  photos: { type: Array, required: true },
  apply: Function,
})
const preview = inject('pinixSheetPreview')
const picker = ref(null),
  busy = ref(false),
  error = ref(''),
  index = ref(0)
const urls = ref({})
defineExpose({ urls, showPhoto })
let alive = true
function showPhoto(i) {
  index.value = i
  preview.value = true
}
function release(hash) {
  URL.revokeObjectURL(urls.value[hash])
  delete urls.value[hash]
}
watch(
  () => props.photos,
  async (list) => {
    for (const hash of Object.keys(urls.value)) if (!list.some((p) => p.hash === hash)) release(hash)
    for (const p of list) {
      if (urls.value[p.hash]) continue
      try {
        const blob = await library.readPhoto(p)
        if (alive && props.photos.includes(p) && !urls.value[p.hash])
          urls.value[p.hash] = URL.createObjectURL(blob)
      } catch (e) {
        error.value = e.message
      }
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  alive = false
  preview.value = false
  for (const hash of Object.keys(urls.value)) release(hash)
})

async function selected(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  busy.value = true
  error.value = ''
  try {
    const blob = await pickedImage(file)
    const photo = await preparePhoto(blob)
    if (!alive) return
    if (props.photos.some((p) => p.hash === photo.hash)) throw Error('这张图已在参考图里。')
    urls.value[photo.hash] = URL.createObjectURL(blob)
    if (!(await props.apply((list) => ({ photos: [...list, photo], blob }))))
      error.value = '图片尚未保存，请返回正文重试。'
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
async function remove(item) {
  try {
    await showConfirmDialog({
      title: '移除这张图？',
      message: item.placements?.length
        ? '同时撤下本章 ' + item.placements.length + ' 处配图。其他章节的引用会保留。'
        : '其他位置引用的图片会保留。',
      confirmButtonText: '移除',
    })
  } catch {
    return
  }
  busy.value = true
  error.value = ''
  try {
    await props.apply((list) => ({ photos: list.filter((p) => p.id !== item.id) }))
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <template v-if="apply">
    <input ref="picker" type="file" hidden accept="image/*" aria-label="选择私密参考图" @change="selected" />
    <p class="muted">只存本机，发布时另选公开图片。</p>
  </template>
  <p v-if="error" role="alert">{{ error }}</p>
  <div v-for="(photo, i) in photos" :key="photo.id" class="photo">
    <div class="row">
      <button
        class="open-photo"
        :aria-label="'预览参考图 ' + (i + 1)"
        :disabled="!urls[photo.hash]"
        @click="showPhoto(i)"
      >
        <img v-if="urls[photo.hash]" :src="urls[photo.hash]" alt="" />
        <small v-if="!$slots.layout">{{ photo.width }} × {{ photo.height }}</small>
      </button>
      <slot :photo="photo" :index="i" :url="urls[photo.hash]" :busy="busy" />
      <button v-if="apply" :aria-label="'移除参考图 ' + (i + 1)" @click="remove(photo)" :disabled="busy">
        <InkIcon name="trash" />
      </button>
    </div>
    <slot name="layout" :photo="photo" :url="urls[photo.hash]" />
  </div>
  <button v-if="apply" class="action" :disabled="busy" @click="picker.click()">
    <InkIcon name="image-square" />{{ busy ? '正在保存' : '从相册添加' }}
  </button>
  <ImagePreview
    v-model:show="preview"
    :images="photos.map((p) => urls[p.hash] || '')"
    :start-position="index"
    :close-on-popstate="false"
    closeable
    teleport="body"
  />
</template>
<style scoped>
.photo {
  border-bottom: 1px solid var(--hairline-soft);
  margin-top: 8px;
}
.open-photo {
  padding: 10px 0;
  gap: 14px;
}
.open-photo img {
  width: 108px;
  height: 86px;
  object-fit: cover;
  border-radius: var(--control-radius);
}
.action {
  margin-top: 20px;
  width: 100%;
}
</style>
