<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { pictureIndex } from '@pinax/core/contracts/communityPictures'
import ReferenceImage from './ReferenceImage.vue'
import PictureResults from './PictureResults.vue'
import { draftObjectsAt } from '../../../../community/content.mjs'
import { imageUrl } from '../../shell/runtime/scope'
import { notice } from '../../shell/runtime/navigation'

const props = defineProps({
  kind: String,
  draft: Object,
  chapter: Object,
  insertion: Number,
  picturePositions: Map,
  attachment: Object,
  context: Object,
  images: Object,
  studio: Object,
  adopt: Function,
  initialReferencePlacement: String,
  initialScenePrompt: String,
})
const emit = defineEmits(['back', 'results', 'again'])
const includeFandoms = ref(false)
const pic = props.attachment
function authorizedOption(m) {
  return {
    reference: { placement: m.placement },
    label: m.caption || '原作授权图',
    src: imageUrl(m.url),
  }
}
const visible = computed(() => {
  if (props.draft.from) return props.context?.objects || []
  return draftObjectsAt(props.draft, chapterId.value)
})
const initialSelected = (() => {
  const pool = props.draft.from ? props.context?.objects || [] : []
  const ids = new Set(pool.map((o) => o.id))
  const preferred = [...(props.draft.related || []), ...(props.draft.characters || [])].filter(
    (id) => !pool.length || ids.has(id),
  )
  return [...new Set(preferred)].slice(0, 3)
})()
function findMatchingAuthorized(placement, selectedIds) {
  const refs = props.context?.references || []
  if (!refs.length) return undefined
  if (placement) {
    const exact = refs.find((m) => m.placement === placement)
    return exact && authorizedOption(exact)
  }
  if (selectedIds?.length) {
    const linked = refs.find((m) => (m.links || []).some((id) => selectedIds.includes(id)))
    if (linked) return authorizedOption(linked)
  }
  return undefined
}
const reference = ref(
  pic?.candidate
    ? { reference: { candidate: pic.candidate }, src: pic.src, label: '私人候选' }
    : pic
      ? { reference: { id: pic.id }, src: props.images[pic.id], label: pic.caption || '我的配图' }
      : findMatchingAuthorized(props.initialReferencePlacement, initialSelected),
)
const chapterId = ref(pic?.chapter || props.chapter.id)
const lines = computed(() => props.picturePositions.get(chapterId.value) || [])
const quote = computed(() => props.context?.quote || '')
const suggested = pic ? pictureIndex(lines.value, pic) : props.insertion
const position = ref(
  suggested >= 0 && lines.value[suggested] ? suggested : quote.value || !lines.value.length ? null : 0,
)
const text = computed(() => (position.value === null ? quote.value : lines.value[position.value]) || '')
const compare = props.kind === 'compare'
const model = computed(() => (compare ? props.studio.tasks.vision : props.studio.tasks.drawing))
const entry = ref(''),
  instruction = ref(props.initialScenePrompt || ''),
  selected = ref(initialSelected),
  working = ref(false),
  error = ref('')
const visualAnchors = computed(() => visible.value.filter((o) => selected.value.includes(o.id) && o.visual))
const canDraw = computed(
  () => text.value || (!compare && (instruction.value.trim() || selected.value.length)),
)
const attachable = computed(() => compare || model.value?.reference)
// When user selects a place or character and has not manually chosen a reference image, auto-attach matching authorized art.
watch(selected, (ids) => {
  if (reference.value || compare || !model.value?.reference) return
  const matched = findMatchingAuthorized('', ids)
  if (matched) reference.value = matched
})
function changeChapter() {
  position.value = lines.value.length ? 0 : null
  selected.value = []
  entry.value = ''
}
let active = true
onBeforeUnmount(() => {
  active = false
})
async function submit() {
  working.value = true
  error.value = ''
  try {
    const job = await props.studio.submit(
      {
        chapter: chapterId.value,
        kind: props.kind,
        includeFandoms: includeFandoms.value,
        after: position.value,
        reference: attachable.value ? reference.value?.reference : undefined,
        selected: compare ? (entry.value ? [entry.value] : []) : selected.value,
        instruction: instruction.value,
      },
      text.value,
    )
    if (!job) return
    if (!active) notice(job.state === 'failed' ? job.result.message : compare ? '对照已完成' : '试画已完成')
    else if (job.state === 'failed') error.value = job.result.message
    else emit('results')
  } catch (e) {
    if (active) error.value = e.message
    else notice(e.message)
  } finally {
    working.value = false
  }
}
</script>
<template>
  <PictureResults
    v-if="kind === 'results'"
    v-bind="{ studio, draft, picturePositions, context, adopt }"
    @back="emit('back')"
    @again="(kind, pic) => emit('again', kind, pic)"
  />
  <section v-else class="stack">
    <div class="row">
      <button class="quiet" @click="emit('back')"><InkIcon name="caret-left" />配图</button>
      <button v-if="studio.pending.length" class="quiet" @click="emit('results')">
        私人候选 · {{ studio.pending.length }} <InkIcon name="caret-right" />
      </button>
    </div>
    <template v-if="model">
      <fieldset :disabled="working" class="stack">
        <select
          v-if="draft.chapters.length > 1"
          aria-label="章节"
          v-model="chapterId"
          @change="changeChapter"
        >
          <option v-for="(c, i) in draft.chapters" :key="c.id" :value="c.id">
            {{ c.title || '第 ' + (i + 1) + ' 章' }}
          </option>
        </select>
        <div class="passage" v-if="text">
          <div class="row">
            <button
              v-if="lines.length > 1"
              aria-label="上一段"
              :disabled="position == null || position === 0"
              @click="position--"
            >
              <InkIcon name="caret-left" />
            </button>
            <small>{{ position == null ? '起笔原句' : '第 ' + (position + 1) + ' 段' }}</small>
            <button
              v-if="lines.length > 1"
              aria-label="下一段"
              :disabled="position === lines.length - 1"
              @click="position = position == null ? 0 : position + 1"
            >
              <InkIcon name="caret-right" />
            </button>
          </div>
          <p>{{ text }}</p>
          <button v-if="quote && lines.length" class="quiet" @click="position = position == null ? 0 : null">
            {{ position == null ? '改用自己的正文' : '改用起笔原句' }}
          </button>
        </div>
        <p v-else-if="compare">先选择需要核对的段落。</p>
        <small v-else>可用画面描述或选中的档案起稿，采用后放在章首。</small>
        <ReferenceImage
          v-if="attachable"
          v-model="reference"
          :draft="draft"
          :images="images"
          :context="context"
          :disabled="working"
        />
        <small v-else>当前模型只接受文字描述。</small>
        <label v-if="draft.fandoms?.length" class="row"
          >附上原作名&emsp;{{ draft.fandoms.join(' × ') }}<input type="checkbox" v-model="includeFandoms"
        /></label>
        <details v-if="visible.length">
          <summary>附上档案 · {{ compare ? (entry ? 1 : 0) : selected.length }}</summary>
          <select v-if="compare" v-model="entry" aria-label="附上档案">
            <option value="">仅对照原文</option>
            <option v-for="o in visible" :key="o.id" :value="o.id">{{ o.name }}</option>
          </select>
          <div v-else class="choices">
            <label v-for="o in visible" :key="o.id"
              ><input
                type="checkbox"
                v-model="selected"
                :value="o.id"
                :disabled="selected.length >= 3 && !selected.includes(o.id)"
              />{{ o.name }}</label
            >
          </div>
        </details>
        <div v-if="visualAnchors.length && !compare" class="visual-anchors">
          <small>已沿用作者确认的固定视觉特征</small>
          <p v-for="o in visualAnchors" :key="o.id">
            <strong>{{ o.name }}</strong
            >：{{ o.visual }}
          </p>
        </div>
        <input
          :aria-label="compare ? '核对要求' : '画面描述'"
          v-model="instruction"
          maxlength="500"
          :placeholder="compare ? '想核对的细节（可选）' : '视角、光线或画风（可选）'"
        />
      </fieldset>
      <small
        >{{ model.model }} · 今日剩余 {{ model.remaining }} 次<br />
        <template v-if="!model.remaining">额度已用完，仍可手动配图。</template>
        <template v-else-if="working || studio.busy">生成中，可以关掉面板，稍后到私人候选查看。</template>
        <template v-else
          >只发送本次要求{{ text ? '、所选原文' : '' }}{{ includeFandoms ? '、作品名' : ''
          }}{{ attachable && reference ? '、参考图' : ''
          }}{{ entry || selected.length ? '、勾选的档案' : '' }}。{{
            model.describe ? '由 ' + studio.tasks.vision.model + ' 整理作画提示。' : ''
          }}</template
        >
      </small>
      <small role="alert" v-if="text?.length > 3000">这一段超过 3,000 字，请先选一段短些的文字。</small>
      <p v-if="error" role="alert">{{ error }}</p>
      <button
        class="action"
        :disabled="
          working ||
          studio.busy ||
          !model.remaining ||
          !canDraw ||
          text.length > 3000 ||
          (compare && !reference)
        "
        @click="submit"
      >
        {{ working ? '生成中…' : compare ? '对照原文' : '试画一张' }}
      </button>
    </template>
    <p v-else>当前没有可用模型，仍可手动配图。</p>
  </section>
</template>
<style scoped>
fieldset {
  min-width: 0;
  padding: 0;
  border: 0;
  margin: 0;
}
.passage {
  border-block: 1px solid var(--hairline-soft);
  padding: 8px 0 12px;
}
.passage p {
  font: 17px/1.8 var(--font-body);
  max-height: 28vh;
  overflow: auto;
  overscroll-behavior: contain;
  margin: 6px 0;
}
summary {
  cursor: pointer;
  line-height: 44px;
  font-size: 14px;
}
.choices {
  display: flex;
  gap: 4px 14px;
  flex-wrap: wrap;
}
.choices label {
  padding: 8px 0;
}
.visual-anchors {
  padding: 8px 10px;
  border-radius: var(--control-radius);
  background: var(--archive-paper, var(--bg-tertiary));
  border: 1px solid var(--hairline-soft, var(--border));
  font-size: 13px;
  color: var(--text-secondary);
}
.visual-anchors p {
  margin: 4px 0 0;
}
</style>
