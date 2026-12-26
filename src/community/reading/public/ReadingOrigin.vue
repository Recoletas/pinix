<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Sheet from '../../shell/ui/Sheet.vue'
import { devicePath, deviceShelf } from '../../../services/reading/deviceBooks'
const props = defineProps({ origin: { type: Object, required: true } })
const router = useRouter()
const show = ref(false),
  info = ref(),
  problem = ref('')
onMounted(async () => {
  try {
    info.value = await deviceShelf.info(props.origin.id)
    if (!info.value) problem.value = '原书已移除，无法回读。'
  } catch (e) {
    problem.value = e.message
  }
})
async function revisit() {
  const { id, offset, encoding } = props.origin
  show.value = false
  await router.push({ path: devicePath(id), state: { readingJump: { id, offset, encoding } } })
}
</script>
<template>
  <button aria-label="速记来源" class="from-book" @click="show = true">
    <span>{{ info?.title || origin.title }}</span
    ><InkIcon name="caret-down" />
  </button>
  <Sheet title="速记来源" :show="show" @close="show = false">
    <article class="stack">
      <strong>{{ info?.title || origin.title }}</strong>
      <small v-if="origin.chapter">{{ origin.chapter }}</small>
      <p v-if="origin.quote" class="excerpt">{{ origin.quote }}</p>
      <p v-if="problem" class="quiet">{{ problem }}</p>
      <button v-else class="action" :disabled="!info" @click="revisit">回到原句</button>
    </article>
  </Sheet>
</template>
<style scoped>
.from-book {
  color: var(--text-secondary);
  padding: 0 8px;
  min-width: 0;
  font-size: 13px;
}
.from-book span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.from-book svg {
  width: 15px;
}
.excerpt {
  white-space: pre-wrap;
  font: 17px/1.8 var(--font-body);
}
</style>
