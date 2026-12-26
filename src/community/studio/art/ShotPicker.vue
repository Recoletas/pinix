<script setup>
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
import { useTrialSession } from '../public/useTrialSession'
import { modelLabel } from '../public/useWritingModels'
import { preview } from '../../shell/runtime/scope'
import InkIcon from '../../shell/ui/InkIcon.vue'
import AssistantModels from '../public/AssistantModels.vue'
import { layoutOf } from '../../../services/writing/chapterPictures'
import { library, worldKey } from '../../../services/writing/privateLibrary'
import { passageLink, readShots } from '../../../services/writing/comicDrafts'

const props = defineProps({ chapter: Object, origin: Object, card: Object, world: Object, loading: Boolean })
const emit = defineEmits(['use'])
const session = reactive(useTrialSession({ matches, reset: resetChoices, task: 'writing' }))
const choices = shallowRef(),
  picked = ref([]),
  showModels = ref(false)
const receipt = ref(''),
  instruction = ref('')
const ranges = props.chapter ? layoutOf(props.chapter.value).ranges : []
const at = ranges.findIndex((r) => r.start === props.origin?.start)
const first = ref(at),
  last = ref(at)
const passage = computed(
  () => at >= 0 && passageLink(props.chapter, { ...ranges[first.value], end: ranges[last.value].end }),
)
const source = computed(
  () => passage.value?.excerpt || [props.card?.name, props.card?.excerpt].filter(Boolean).join('\n'),
)
const limit = 3000
const selected = computed(() => session.models.selected)
const keyNeeded = computed(() => session.quota?.byok && !session.quota.free)
async function matches() {
  if (props.chapter) return (await library.read(props.chapter.key))?.value.revision === props.origin.version
  const { bookId, worldbookId, worldRevision } = props.world.target
  return (await library.read(worldKey(bookId, worldbookId)))?.value.revision === worldRevision
}
function resetChoices() {
  picked.value = []
  receipt.value = ''
  choices.value = null
}
onMounted(() => session.prepare(false))
async function generate() {
  if (!session.quota || !selected.value) {
    if (!selected.value || preview.value) showModels.value = true
    else await session.prepare()
    return
  }
  const input = {
    kind: 'manuscript',
    mode: 'shots',
    instruction: instruction.value.trim() || '分四个镜头。',
    text: source.value,
    before: '',
    after: '',
  }
  const label = modelLabel(selected.value)
  const result = await session.exchange(input)
  if (!result) return
  try {
    choices.value = readShots(result.text, input.text)
    receipt.value = [label, result.tokens && result.tokens + ' token'].filter(Boolean).join(' · ')
  } catch (e) {
    session.error = e.message
  }
}
function choose(i) {
  if (picked.value.includes(i)) picked.value = picked.value.filter((n) => n !== i)
  else if (picked.value.length < 2) picked.value.push(i)
}
async function use() {
  try {
    await session.verify()
    emit('use', {
      passage: passage.value,
      shots: picked.value.map((i) => choices.value.panels[i]),
      script: choices.value,
    })
  } catch (e) {
    session.error = e.message
  }
}
function back() {
  if (session.sending) {
    session.stop()
    return true
  }
  if (showModels.value) {
    showModels.value = false
    return true
  }
  if (choices.value) {
    resetChoices()
    return true
  }
  return false
}
defineExpose({
  back,
  title: computed(() => (showModels.value ? '助手模型' : choices.value ? '挑两个镜头' : '分镜建议')),
})
</script>

<template>
  <AssistantModels v-if="showModels" :session="session" @close="showModels = false" />
  <section v-else class="shots">
    <p v-if="session.error" role="alert">{{ session.error }}</p>
    <template v-if="choices">
      <small>{{ receipt }}</small>
      <button
        v-for="(item, i) in choices.panels"
        :key="i"
        class="shot"
        :aria-pressed="picked.includes(i)"
        :disabled="!picked.includes(i) && picked.length === 2"
        @click="choose(i)"
      >
        <span>{{ picked.includes(i) ? picked.indexOf(i) + 1 : '' }}</span>
        <span
          ><strong>{{ item.visual }}</strong
          ><small v-for="(d, n) of item.dialogue" :key="n">{{ d.speaker }} {{ d.text }}</small
          ><small v-if="item.caption">{{ item.caption }}</small></span
        >
      </button>
      <div class="row">
        <button @click="resetChoices">重选素材</button>
        <button class="action" :disabled="loading || picked.length !== 2" @click="use">按选中顺序排格</button>
      </div>
    </template>
    <template v-else>
      <div v-if="at >= 0" class="row">
        <button :disabled="session.sending || first <= 0" @click="first--">
          <InkIcon name="plus" />上一段
        </button>
        <button :disabled="session.sending || first === last" @click="first = last = at">本段</button>
        <button :disabled="session.sending || last === ranges.length - 1" @click="last++">
          下一段<InkIcon name="plus" />
        </button>
      </div>
      <p class="material">{{ source }}</p>
      <small>{{ source.length > limit ? '请缩短到 3000 字以内' : '仅发送以上文字和要求，不附图' }}</small>
      <textarea
        v-model="instruction"
        :disabled="session.sending"
        aria-label="分镜要求"
        maxlength="500"
        rows="2"
        placeholder="希望怎样切换镜头？（可选）"
      />
      <input
        v-if="keyNeeded"
        v-model="session.secret"
        type="password"
        autocomplete="off"
        placeholder="本次请求密钥"
        aria-label="本次请求密钥"
      />
      <div class="row">
        <button class="model" :disabled="session.sending" @click="showModels = true">
          <span>{{ modelLabel(selected) || '选择模型' }}</span
          ><InkIcon name="caret-down" />
        </button>
        <button v-if="session.sending" @click="session.stop">停止</button>
        <button
          v-else
          class="action"
          :disabled="session.preparing || !source || source.length > limit || (keyNeeded && !session.secret)"
          @click="generate"
        >
          {{ !selected ? '选模型' : !session.quota ? '登录' : '生成四个镜头' }}
        </button>
      </div>
    </template>
  </section>
</template>
<style scoped>
.shots .row {
  justify-content: space-between;
  gap: 10px;
}
.shots .row button {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 48px;
}
.shots .row button:not(.action) {
  padding-inline: 0;
}
.row .model {
  min-width: 0;
  flex: 1;
  justify-content: flex-start;
}
.model span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.material {
  font: 17px/1.88 var(--prose);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 8px 0 14px;
  max-height: 32dvh;
  overflow: auto;
}
.shots textarea {
  background: transparent;
  border: 0;
  border-top: 1px solid var(--hairline-soft);
  border-radius: 0;
  margin: 18px 0 8px;
  display: block;
  width: 100%;
  padding: 16px 0;
  font:
    16px/1.7 system-ui,
    sans-serif;
}
.shot {
  display: grid;
  grid-template-columns: 23px minmax(0, 1fr);
  align-items: start;
  justify-content: start;
  gap: 14px;
  width: 100%;
  text-align: left;
  padding: 18px 0;
  line-height: 1.7;
  border-bottom: 1px solid var(--hairline-soft);
}
.shot strong {
  font: 16px/1.75 var(--prose);
  overflow-wrap: anywhere;
}
.shot small {
  display: block;
  margin-top: 5px;
  overflow-wrap: anywhere;
}
.shot > span:first-child {
  border-radius: 50%;
  border: 1px solid var(--text-secondary);
  width: 23px;
  height: 23px;
  font: 600 14px/21px system-ui;
  text-align: center;
  flex: none;
  margin-top: 2px;
}
.shot[aria-pressed='true'] > span:first-child {
  color: var(--surface-workbench);
  background: var(--text-primary);
  border-color: var(--text-primary);
}
.shot + .row {
  padding-top: 16px;
}
</style>
