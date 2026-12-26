<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { ref } from 'vue'
import { pickedImage } from '../../shell/runtime/media'
import { reduceFrame } from '../../../services/writing/sceneSketch'

defineProps({ disabled: Boolean })
const emit = defineEmits(['frame', 'working'])
const picker = ref()
const processing = ref(false)
const error = ref('')
async function choose(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  processing.value = true
  emit('working', true)
  error.value = ''
  try {
    const preview = await reduceFrame(await pickedImage(file))
    emit('frame', preview)
  } catch {
    error.value = '无法读取这张图，请重新选择。'
  } finally {
    processing.value = false
    emit('working', false)
  }
}
</script>
<template>
  <button
    type="button"
    class="album-picker"
    aria-label="从相册选图"
    :disabled="disabled || processing"
    @click="picker.click()"
  >
    <InkIcon name="image-square" /><slot>从相册选图</slot>
  </button>
  <input ref="picker" type="file" accept="image/*" hidden aria-label="选择本次图片" @change="choose" />
  <small v-if="error" role="alert">{{ error }}</small>
</template>
<style scoped>
.album-picker {
  padding: 0;
  font-size: 14px;
  gap: 6px;
  color: var(--text-secondary);
}
</style>
