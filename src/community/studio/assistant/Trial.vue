<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import { draftObjectsAt } from '../../../../community/content.mjs'
import AssistantModels from '../public/AssistantModels.vue'
import { modelLabel } from '../public/useWritingModels'
import { trialHints, trialRevision } from './trialText'
import { useTrialSession } from '../public/useTrialSession'
import Discussion from './Discussion.vue'
import '../world/worldLookup.css'
import ReferenceImage from '../art/ReferenceImage.vue'
const { draft, context, selection, studio, images, count } = defineProps({
  draft: Object,
  context: Object,
  selection: Object,
  studio: Object,
  images: Object,
  count: Number,
})
const includeFandoms = ref(false)
const attachment = ref()
const actor = ref(draft.mode === 'viewpoint' ? draft.characters[0] : '')
const people = computed(() =>
  (draft.from ? context?.objects || [] : draftObjectsAt(draft, selection.chapter)).filter(
    (o) => o.kind === 'person',
  ),
)
const vision = computed(() => studio.tasks.vision)
const model = computed(() => (attachment.value ? vision.value : quota.value))
const emit = defineEmits(['generated', 'adopt'])
const cancel = new AbortController()
onBeforeUnmount(() => cancel.abort())
const input = ref(''),
  response = ref(null),
  working = ref(false)
const mode = ref(selection.text ? 'rewrite' : 'continue')
const hint = computed(() => trialHints[mode.value])
const active = ref('ask')
const discussion = ref()
const source = computed(() => {
  const f = draft.from
  if (!f) return
  return {
    id: f.id,
    version: f.version,
    chapter: f.chapter,
    paragraph: f.paragraph,
    at: draft.at,
    actor: draft.mode === 'viewpoint' ? draft.characters[0] : '',
  }
})
function editFor() {
  return {
    chapter: selection.chapter,
    start: selection.start,
    end: selection.end,
    original: selection.text,
    anchor: selection.anchor,
    mode: 'continue',
  }
}
const session = useTrialSession({
  personal: false,
  matches() {
    const body = draft.chapters.find((c) => c.id === selection.chapter)?.body
    return trialRevision(body, editFor())
  },
  reset() {
    response.value = null
  },
})
const { quota, error, prepare, secret, sending } = session
const chat = reactive({
  ...session,
  hasSelection: Boolean(selection.text),
  exchange(input) {
    return session.exchange({ ...input, kind: 'draft', mode: 'ask', source: source.value, evidence: [] })
  },
})
const choosing = ref(false)
const picker = ref()
const back = computed(() => {
  if (choosing.value) return picker.value?.back || (() => { choosing.value = false })
  if (discussion.value?.back) return discussion.value.back
  if (sending.value) return session.stop
  return active.value === 'trial' && !working.value ? () => switchTool('ask') : undefined
})
const title = computed(
  () => picker.value?.title || discussion.value?.title || (active.value === 'trial' ? '改写与续写' : ''),
)
defineExpose({ back, title })
function switchTool(tab) {
  active.value = tab
  secret.value = ''
}
function insert(answer) {
  emit('adopt', { id: crypto.randomUUID(), ...editFor(), value: answer.text })
}
onMounted(() => prepare(false))
async function submit() {
  if (working.value) return
  if (count >= 12) {
    error.value = '已保存 12 份试读稿，请先整理后再生成。'
    return
  }
  working.value = true
  error.value = ''
  response.value = null
  try {
    const chosen = mode.value
    if (attachment.value) {
      secret.value = ''
      const job = await studio.submit(
        {
          kind: 'write',
          includeFandoms: includeFandoms.value,
          actor: actor.value || undefined,
          chapter: selection.chapter,
          reference: attachment.value.reference,
          selection: { start: selection.start, end: selection.end, mode: chosen },
          instruction: input.value.trim() || hint.value,
        },
        selection.text,
      )
      if (!job || cancel.signal.aborted) return
      if (job.state === 'failed') throw Error(job.result.message)
      if (job.state === 'ready')
        response.value = { ...job.result, variation: studio.variants.find((v) => v.id === job.id) }
      return
    }
    const result = await session.exchange(
      {
        mode: mode.value,
        text: selection.text,
        fandoms: includeFandoms.value ? draft.fandoms : undefined,
        before: selection.before,
        after: selection.after,
        instruction: input.value.trim() || hint.value,
        premise: draft.diff.join('\n').slice(0, 1000),
        style: draft.style,
        source: source.value,
        selected: [...draft.characters, ...draft.related].slice(0, 12),
      },
      [],
    )
    if (cancel.signal.aborted || !result) return
    const variation = {
      id: crypto.randomUUID(),
      chapter: selection.chapter,
      mode: chosen,
      start: selection.start,
      end: selection.end,
      original: selection.text,
      anchor: selection.anchor,
      value: result.text,
      created: Date.now(),
    }
    emit('generated', variation)
    response.value = { ...result, variation }
  } catch (e) {
    if (cancel.signal.aborted) return
    error.value = e.message
    if ([429, 502].includes(e.status)) await prepare(false)
  } finally {
    secret.value = ''
    working.value = false
  }
}
function adopt() {
  emit('adopt', response.value.variation)
}
</script>
<template>
  <section class="world-lookup" :class="{ 'writing-trial talking': active === 'ask' }">
    <div class="world-tabs" v-if="active === 'trial' && !choosing">
      <button :aria-pressed="active === 'ask'" :disabled="working" @click="switchTool('ask')">讨论</button>
      <button :aria-pressed="active === 'trial'" :disabled="sending" @click="switchTool('trial')">
        改写与续写
      </button>
    </div>
    <p v-if="error" role="alert">
      {{ error }}<button v-if="!quota" class="quiet" @click="prepare()">重试</button>
    </p>
    <Discussion
      v-show="active === 'ask'"
      ref="discussion"
      :selection="selection"
      :session="chat"
      v-model:secret="secret"
      :apply="insert"
    >
      <template #shortcuts>
        <button :disabled="sending" @click="switchTool('trial')">改写与续写</button>
      </template>
    </Discussion>
    <AssistantModels v-if="choosing" ref="picker" :session="chat" @close="choosing = false" />
    <form v-if="active === 'trial' && quota && !choosing" class="stack" @submit.prevent="submit">
      <ReferenceImage
        v-if="vision"
        v-model="attachment"
        :draft="draft"
        :images="images"
        :context="context"
        :disabled="working"
        @update:model-value="response = null"
      />
      <small v-else-if="studio.error"
        >{{ studio.error }}<button type="button" @click="studio.refresh">重试</button></small
      >
      <small v-else-if="studio.tasks.vision === null">当前试读仅支持文字。</small>
      <button v-if="!model?.model" type="button" class="link" @click="choosing = true">
        选择模型<InkIcon name="caret-down" />
      </button>
      <template v-else>
        <div>
          <strong v-if="attachment">{{ modelLabel(model) }}</strong>
          <button
            v-else
            type="button"
            class="model-trigger"
            aria-label="选择模型"
            :disabled="working"
            @click="choosing = true"
          >
            <span>{{ modelLabel(model) }}</span
            ><InkIcon name="caret-down" />
          </button>
          <small
            >{{ !attachment && quota.byok ? model.provider + ' · ' : '' }}今日剩余
            {{ model.remaining }} 次<template v-if="!attachment && quota.byok"
              >，免费 {{ quota.free }} 次</template
            ></small
          >
        </div>
        <label v-if="attachment && people.length"
          >视角人物
          <select v-model="actor" :disabled="working || draft.mode === 'viewpoint'" @change="response = null">
            <option value="">沿用这段文字的视角</option>
            <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>
        <div v-if="selection.text" class="line-tabs">
          <button
            type="button"
            :disabled="working"
            :aria-pressed="mode === 'rewrite'"
            @click="
              () => {
                mode = 'rewrite'
                response = null
              }
            "
          >
            仅改选段</button
          ><button
            type="button"
            :disabled="working"
            :aria-pressed="mode === 'continue'"
            @click="
              () => {
                mode = 'continue'
                response = null
              }
            "
          >
            接着写
          </button>
        </div>
        <p v-if="selection.text" class="excerpt">{{ selection.text }}</p>
        <label v-if="draft.fandoms?.length" class="row"
          >附上原作名&emsp;{{ draft.fandoms.join(' × ') }}<input type="checkbox" v-model="includeFandoms"
        /></label>
        <label
          >微调要求<input v-model="input" :placeholder="hint" maxlength="500" autocomplete="off"
        /></label>
        <details v-if="!attachment && quota.byok && quota.remaining" :open="quota.free === 0">
          <summary>使用自己的密钥</summary>
          <input
            v-model="secret"
            type="password"
            autocomplete="off"
            :required="!quota.free"
            placeholder="仅本次请求使用"
          />
          <small>仅在信任社区服务器和上方模型服务时填写。密钥经社区转发。</small>
        </details>
        <small v-if="attachment">{{
          !vision.remaining
            ? '今天的看图额度已用完，移除附件可继续文字试读。'
            : '会发送这张图、选段与附近文字、已知资料和创作要求。'
        }}</small>
        <small v-else-if="quota.remaining < 1 || (!quota.free && !quota.byok)"
          >今天的试读额度已用完，已保存的稿件仍可采用。</small
        >
        <small v-else-if="context"
          >将发送起笔原句、所选档案、已知事实、草稿选段及附近文字、创作偏好和要求，最多生成 1,200
          个词元。</small
        >
        <small v-else>将发送选段及附近文字、创作偏好和要求，最多生成 1,200 个词元。</small>
        <p v-if="response" class="result">{{ response.text }}</p>
        <small v-if="response"
          >仅存入私人草稿
          <span v-if="response.tokens">· 用量 {{ response.tokens.toLocaleString() }}</span></small
        >
        <div class="row">
          <button
            class="subtle"
            :disabled="
              working || model.remaining < 1 || (attachment ? !!studio.busy : !quota.free && !quota.byok)
            "
          >
            {{ working ? '正在试写…' : response ? '再试一次' : '生成私人试读稿' }}
          </button>
          <button type="button" class="action" v-if="response" @click="adopt">采用到草稿</button>
        </div>
      </template>
    </form>
  </section>
</template>
<style scoped>
.result {
  white-space: pre-line;
  font: 17px/1.9 var(--font-body);
}
summary {
  min-height: 44px;
  line-height: 44px;
}
</style>
