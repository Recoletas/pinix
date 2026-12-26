<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { library, blankNote } from '../../services/writing/privateLibrary'
import { locationFor } from '../studio/public/locations'
import { notice } from '../shell/runtime/navigation'

const props = defineProps({ origin: Object, selected: String })
const emit = defineEmits(['saved'])
const router = useRouter()
const thought = ref(''),
  excerpt = ref(false),
  saving = ref(false),
  error = ref('')
async function keep(write) {
  if (saving.value || !thought.value.trim()) return
  saving.value = true
  error.value = ''
  try {
    const row = await library
      .save(blankNote(), {
        content: thought.value,
        readingOrigin: { ...props.origin, ...(excerpt.value && { quote: props.selected }) },
      })
      .catch((e) => {
        if (!e.committed) throw e
        notice(e.message)
        return e.committed
      })
    emit('saved')
    if (write) await router.push(locationFor(row))
    else notice('已存入写作 · 速记')
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <form class="stack" @submit.prevent="keep(false)">
    <small>{{ [origin.title, origin.chapter].filter(Boolean).join(' · ') }}</small>
    <blockquote v-if="selected">{{ selected }}</blockquote>
    <textarea
      aria-label="我的想法"
      v-model="thought"
      placeholder="写下这一刻的想法…"
      rows="4"
      spellcheck="false"
    ></textarea>
    <label class="row" v-if="selected">同时摘录选文<input type="checkbox" v-model="excerpt" /></label>
    <p role="alert" v-if="error">{{ error }}</p>
    <div class="row">
      <button class="link" type="button" :disabled="saving || !thought.trim()" @click="keep(true)">
        去写作继续
      </button>
      <button class="action" :disabled="saving || !thought.trim()">保存速记</button>
    </div>
  </form>
</template>
<style scoped>
blockquote {
  overflow: auto;
  max-height: 20dvh;
  margin: 0;
  white-space: pre-wrap;
  font: 16px/1.7 var(--font-body);
}
</style>
