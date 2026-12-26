<script setup>
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { buildComicPanelImageRequest } from '@pinax/core/media/comicImagePrompt'
import { previewFrame, sketchImage } from '../../../services/writing/sceneSketch'
import { me, preview, sessionScope } from '../../shell/runtime/scope'
import { api } from '../../shell/runtime/session'
import { ui } from '../../shell/runtime/navigation'
import { useVisualJobs } from './useVisualJobs'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({
  row: Object,
  panel: Object,
  previous: Object,
  stale: Boolean,
  links: Array,
  world: Object,
  save: Function,
  accept: Function,
})
const owner = computed(() => (!preview.value && me.value ? sessionScope() : ''))
const task = ref('draw')
const original = props.links.find((l) => l.refType === 'chapter')?.excerpt
const places = props.links.filter((l) => l.refType === 'worldbook-entry')
const checks = {
  动作: '对照原句，动作和方向对得上吗？',
  视角: '顺着人物的视线，画中哪些细节是他此刻能看见的？',
  道具: '原文提到的物件，在画里由谁拿着、放在哪里？',
}
const point = ref('动作')
const notes = ref({ draw: '', compare: '' })
const appearance = ref('')
const visual = ref(props.panel.visual)
const frame = ref(''),
  source = shallowRef(null),
  issue = ref(''),
  focus = ref('')
const saving = ref(false)
const candidate = shallowRef(null)
const receipt = shallowRef()
const proof = computed(() => task.value === 'compare')
const request = computed(() =>
  [proof.value && checks[point.value], notes.value[task.value].trim()].filter(Boolean).join('\n'),
)
const refs = computed(() => {
  const list = []
  function include(photo, title, crop = '') {
    if (!photo) return
    const id = photo.hash + crop
    if (!list.some((item) => item.id === id)) list.push({ id, photo, title, crop })
  }
  const take = (id) => props.row.photos.find((p) => p.id === id)
  include(take(props.panel.selectedTakeId), '本格', props.panel.crop)
  include(take(props.previous?.selectedTakeId), '上一格', props.previous?.crop)
  for (const link of props.links) {
    if (link.refType === 'image' && link.reference) include(take(link.refId), '参考图')
    if (link.refType === 'worldbook-entry') {
      const card = props.world.entries.find((e) => e.id === link.refId)
      include(
        props.world.photos.find((p) => p.hash === card?.referenceHash),
        link.name,
      )
    }
  }
  return list
})
const scope = computed(() =>
  sha256HexOfText(JSON.stringify([owner.value, props.row.bookId, props.row.id, props.panel.id])),
)
const jobs = useVisualJobs({
  scene: true,
  record: scope,
  ready: computed(() => !!owner.value),
  wrongAccount: computed(() => !owner.value),
  async saveForVisual() {
    if (!(await props.save())) throw Error('请先保存画页。')
    return { scene: scope.value, revision: props.row.value.revision, world: props.world.target.worldRevision }
  },
})
const available = computed(() => (proof.value ? jobs.tasks.vision : jobs.tasks.drawing))
const text = computed(() =>
  proof.value
    ? original
    : buildComicPanelImageRequest({
        panel: { visual: visual.value, direction: props.panel.direction },
        targetAspect: '2:1',
      }).prompt,
)
const history = computed(() => jobs.tasks.jobs.filter((j) => j.state !== 'running'))
const selected = computed(() => history.value.find((j) => j.id === focus.value))
const pending = computed(() => jobs.tasks.jobs.find((j) => j.state === 'running')?.id || jobs.requestId)
let active = true
onScopeDispose(() => {
  active = false
})
watch(owner, () => {
  focus.value = ''
  receipt.value = null
  candidate.value = null
  notes.value = { draw: '', compare: '' }
  appearance.value = ''
  frame.value = ''
  source.value = null
})
watch(source, async (selection, _, cleanup) => {
  let valid = true
  cleanup(() => {
    valid = false
  })
  frame.value = ''
  issue.value = ''
  if (!selection) return
  try {
    const value = await previewFrame(selection.photo, selection.crop)
    if (valid) frame.value = value
  } catch (e) {
    if (valid) issue.value = e.message
  }
})
watch(selected, async (job, _, cleanup) => {
  let valid = true
  cleanup(() => {
    valid = false
  })
  candidate.value = null
  if (job?.kind !== 'draw' || job.state !== 'ready') return
  try {
    const { data } = await api('/visual/' + job.id + '/image')
    if (valid) candidate.value = data
  } catch (e) {
    if (valid) issue.value = e.message
  }
})
function choose(mode) {
  if (task.value === mode) return
  task.value = mode
  issue.value = ''
  source.value = proof.value && props.panel.selectedTakeId ? refs.value[0] : null
}
function login() {
  ui.authMode = 'login'
  ui.panel = 'account'
}
async function send() {
  issue.value = ''
  const sent = proof.value && {
    frame: frame.value,
    title: source.value.title,
    point: point.value,
    request: request.value,
  }
  try {
    const result = await jobs.submit(
      {
        kind: task.value,
        text: text.value,
        start: 0,
        model: available.value.model,
        appearance: appearance.value,
        instruction: request.value,
        ...(frame.value && { reference: { preview: frame.value.split(',')[1] } }),
      },
      text.value,
    )
    if (result && active) {
      if (sent) receipt.value = { ...sent, id: result.id }
      focus.value = result.id
    }
  } catch (e) {
    issue.value = e.message
  }
}
async function keep() {
  saving.value = true
  const job = selected.value
  try {
    const file = await sketchImage(candidate.value)
    if (!active || job !== selected.value) return
    if (await props.accept(props.panel.id, file)) {
      if (active && job === selected.value) await jobs.dismiss(job.id)
      if (active) focus.value = ''
    }
  } catch (e) {
    issue.value = e.message
  } finally {
    saving.value = false
  }
}
function back() {
  if (saving.value) return true
  if (!focus.value) return false
  focus.value = ''
  issue.value = ''
  return true
}
async function discard(id) {
  if ((await jobs.dismiss(id)) && focus.value === id) back()
}
defineExpose({
  back,
  proof: computed(() => (selected.value ? selected.value.kind === 'compare' : proof.value)),
})
</script>

<template>
  <section class="proof">
    <p v-if="issue || jobs.error" role="alert">{{ issue || jobs.error }}</p>
    <template v-if="selected">
      <template v-if="receipt?.id === selected.id">
        <img class="sample" :src="receipt.frame" alt="已发送的画面" />
        <p class="original">{{ original }}</p>
        <small>{{ receipt.title }} · {{ receipt.point }} &ensp;{{ receipt.request }}</small>
      </template>
      <p v-if="selected.state === 'failed'" role="alert">{{ selected.result.message }}</p>
      <img v-else-if="candidate" :src="candidate" alt="本格试画" />
      <p v-else class="answer">{{ selected.result.text || '正在取回试画…' }}</p>
      <small v-if="selected.result.model">
        {{ selected.result.model
        }}<template v-if="selected.result.tokens"> · {{ selected.result.tokens }} tokens</template>
      </small>
      <div class="row">
        <button v-if="candidate" class="action" :disabled="saving" @click="keep">保留为候选</button>
        <button :disabled="saving" @click="discard(selected.id)">移除结果</button>
      </div>
    </template>
    <template v-else-if="!owner">
      <p v-if="preview">试读模式下可以用相册和本书配图排格。连接社区后可试画。</p>
      <button v-else class="link" @click="login">登录后使用社区图像模型</button>
    </template>
    <template v-else>
      <p v-if="stale">原句已变动。回到画格重新关联后可对照。</p>
      <nav v-else-if="original && refs.length" class="row">
        <button :aria-pressed="!proof" @click="choose('draw')">试画这格</button>
        <button :aria-pressed="proof" @click="choose('compare')">对照原文</button>
      </nav>
      <p v-if="jobs.busy">正在处理这一格，可以返回继续编辑。</p>
      <template v-else-if="available">
        <p v-if="proof" class="answer">{{ original }}</p>
        <textarea
          v-else
          v-model="visual"
          rows="3"
          aria-label="本次画面"
          maxlength="520"
          placeholder="本格需要画出什么？"
        />
        <div v-if="places.length" class="row options">
          <button
            v-for="place in places"
            :key="place.refId"
            @click="appearance = [place.name, place.excerpt].filter(Boolean).join('，').slice(0, 600)"
          >
            <InkIcon name="book-open" />{{ place.name }}
          </button>
        </div>
        <textarea
          v-if="places.length || appearance"
          v-model="appearance"
          rows="2"
          maxlength="600"
          aria-label="外观参考"
          placeholder="人物或环境（可选）"
        />
        <div v-if="refs.length && (proof || available.reference)" class="row options">
          <button
            v-for="r in refs"
            :key="r.id"
            :aria-pressed="source?.id === r.id"
            @click="source = source?.id === r.id ? null : r"
          >
            <InkIcon name="image" />{{ r.title }}
          </button>
        </div>
        <img v-if="frame" class="sample" :src="frame" alt="本次发送的参考图" />
        <div v-if="proof" class="row checks">
          <button
            v-for="(_, name) in checks"
            :key="name"
            :aria-pressed="point === name"
            @click="point = name"
          >
            {{ name }}
          </button>
        </div>
        <textarea
          v-model="notes[task]"
          :aria-label="proof ? '补充问题' : '试画要求'"
          rows="2"
          :maxlength="proof ? 460 : 500"
          :placeholder="proof ? checks[point] : '画风、构图或光线（可选）'"
        />
        <details>
          <summary>发送给 {{ available.provider }} · {{ available.model }}</summary>
          <p class="detail">{{ proof ? request : text }}</p>
          <small v-if="available.describe">由 {{ jobs.tasks.vision.model }} 整理提示词</small>
        </details>
        <div class="row footer">
          <small>今日剩 {{ available.remaining }} 次</small>
          <button
            class="action"
            :disabled="!available.remaining || (!proof && !visual.trim()) || ((proof || source) && !frame)"
            @click="send"
          >
            {{ proof ? '确认对照' : '确认试画' }} · 1 次
          </button>
        </div>
      </template>
      <p v-else-if="available === null">此项模型未接入，可以用相册选图。</p>
      <p v-else-if="!jobs.error">正在读取图像模型…</p>
      <button v-if="jobs.error || jobs.busy" @click="jobs.refresh">刷新</button>
      <button v-if="pending" @click="jobs.dismiss(pending)">停止</button>
      <button class="result" v-for="job in history" :key="job.id" @click="focus = job.id">
        {{ job.kind === 'draw' ? '试画' : '对照' }}
        <small>{{ job.state === 'failed' ? '未完成' : job.result.model }}</small
        ><InkIcon name="caret-right" />
      </button>
    </template>
  </section>
</template>
<style scoped>
.proof {
  padding-bottom: 20px;
}
.proof .row {
  min-height: 48px;
  justify-content: flex-start;
  gap: 22px;
}
.proof button:not(.action) {
  padding-inline: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 46px;
}
.proof textarea {
  display: block;
  width: 100%;
  font: 16px/1.76 var(--prose);
  background: none;
  border: none;
  border-radius: 0;
  border-bottom: 1px solid var(--hairline-soft);
  padding: 12px 0;
  resize: none;
}
.proof img {
  display: block;
  width: 100%;
  height: auto;
  object-fit: contain;
  margin: 12px 0;
}
.proof .sample {
  max-height: 176px;
  border-radius: 3px;
  max-width: 100%;
  margin: 4px auto;
}
.proof .checks button {
  min-width: 44px;
}
.proof summary {
  padding: 14px 0;
  color: var(--text-secondary);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.proof p {
  margin: 10px 0 18px;
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.detail {
  font-size: 13px;
  color: var(--text-secondary);
}
.proof .answer {
  margin: 4px 0 8px;
  font: 17px/1.8 var(--prose);
}
.original {
  font: 16px var(--prose);
  padding-bottom: 14px;
  border-bottom: 1px solid var(--hairline-soft);
}
.proof .footer {
  justify-content: space-between;
  gap: 8px;
}
.proof .result {
  width: 100%;
  border-top: 1px solid var(--hairline-soft);
  margin-top: 12px;
}
.result svg {
  margin-left: auto;
}
.proof .options {
  overflow: auto;
  scrollbar-width: none;
}
.options button {
  white-space: nowrap;
}
[aria-pressed='true'] {
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: 7px;
}
</style>
