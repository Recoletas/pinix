<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import { api } from '../../shell/runtime/session'
import { imageUrl } from '../../shell/runtime/scope'
import { pickedImage } from '../../shell/runtime/media'

const props = defineProps({ draft: Object, images: Object, context: Object, disabled: Boolean })
const model = defineModel({ type: Object })
const picking = ref(false),
  uploading = ref(false),
  error = ref('')
const options = computed(() => {
  const mine = new Map(
    props.draft.images.map((m) => [
      m.id,
      { reference: { id: m.id }, label: m.caption || '我的配图', src: props.images[m.id] },
    ]),
  )
  const authorized = (props.context?.references || []).map((m) => ({
    reference: { placement: m.placement },
    label: m.caption || '原作授权图',
    src: imageUrl(m.url),
  }))
  const origin = props.draft.from?.placement
  if (origin)
    authorized.sort(
      (a, b) => Number(b.reference.placement === origin) - Number(a.reference.placement === origin),
    )
  return [...authorized, ...mine.values()]
})
function choose(option) {
  model.value = option
  picking.value = false
  error.value = ''
}
async function upload(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  uploading.value = true
  try {
    if (file.size > 8 * 1024 * 1024) throw Error('参考图请控制在 8 MB 以内。')
    const { id } = await api('/images', await pickedImage(file))
    const preview = await api('/images/' + id + '?thumb=1')
    choose({ reference: { id }, label: '我的参考图', src: preview.data })
  } catch (e) {
    error.value = e.message
  } finally {
    uploading.value = false
  }
}
</script>
<template>
  <div class="attachment">
    <div v-if="model" class="row">
      <img :src="model.src" alt="本次参考图" />
      <small class="spacer">{{ model.label }}</small>
      <button type="button" :disabled="disabled" @click="choose()" aria-label="移除参考图"><InkIcon name="x" /></button>
    </div>
    <template v-else>
      <button
        v-if="options.length"
        type="button"
        class="quiet"
        :disabled="disabled"
        :aria-expanded="picking"
        @click="picking = !picking"
      >
        <InkIcon name="image-square" />{{ picking ? '收起参考图' : '添加参考图' }}
      </button>
      <div v-if="picking" class="strip">
        <button
          v-for="o in options"
          :key="o.reference.id || o.reference.placement"
          type="button"
          @click="choose(o)"
          :disabled="disabled || uploading"
        >
          <img :src="o.src" alt="" /><small
            >{{ o.reference.placement && o.reference.placement === draft.from?.placement ? '起笔插画 · ' : ''
            }}{{ o.label }}</small
          >
        </button>
      </div>
      <label v-if="picking || !options.length" class="quiet">
        <InkIcon name="image-square" />{{ uploading ? '正在上传…' : picking ? '从相册选择' : '添加参考图' }}
        <input
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          :disabled="uploading || disabled"
          @change="upload"
        />
      </label>
      <small role="alert" v-if="error">{{ error }}</small>
    </template>
  </div>
</template>
<style scoped>
.attachment {
  min-width: 0;
}
img {
  width: 88px;
  height: 60px;
  object-fit: cover;
  border-radius: 6px;
}
.strip {
  display: flex;
  gap: 12px;
  overflow: auto;
  padding: 4px 0;
  scroll-snap-type: x proximity;
}
.strip button {
  display: grid;
  gap: 4px;
  flex: none;
  width: 88px;
  padding: 0;
  scroll-snap-align: start;
}
.strip small {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: left;
}
.spacer {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.quiet {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0;
}
</style>
