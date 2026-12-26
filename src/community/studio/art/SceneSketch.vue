<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref, watch, nextTick } from 'vue'
import { preview } from '../../shell/runtime/scope'
import { generatedFrame } from '../../../services/writing/sceneSketch'
import { useSceneSketch } from './useSceneSketch'
import FramePicker from './FramePicker.vue'
import '../world/worldLookup.css'

const props = defineProps({
  chapter: Object,
  initial: Object,
  thumbnails: Object,
  matches: Function,
  apply: Function,
  applyTrial: Function,
  standalone: Boolean,
})
const emit = defineEmits(['done', 'discuss'])
const {
  jobs,
  preparing,
  ready,
  loading,
  passage,
  choose,
  kind,
  appearance,
  model,
  account,
  cards,
  choices,
  addFrame,
  selected,
  frame,
  instruction,
  before,
  after,
  submit,
  focus,
  job,
  picture,
  error,
  saving,
  valid,
  take,
  rewrite,
  annotate,
  connect,
  online,
  compared,
} = useSceneSketch(props, emit)
const names = { draw: '画这一场', compare: '对照原文', write: '看图试写' }
const picking = ref(false)
const hasText = computed(() => Boolean(passage.text.trim()))
const isChapter = props.chapter.kind === 'chapter'
const prompt = {
  draw: '可指定景别、光线或构图',
  compare: '想核对哪一处细节？',
  write: '想补进哪一个画面细节？',
}
const actions = { draw: '确认试画', compare: '确认对照', write: '确认试写' }
const history = computed(() => jobs.tasks.jobs.filter((j) => j.state === 'ready' || j.state === 'failed'))
const pending = computed(() => jobs.tasks.jobs.find((j) => j.state === 'running')?.id || jobs.requestId)
const supply = computed(() => kind.value !== 'draw' || model.value?.reference)
const inputSize = computed(
  () =>
    passage.text.length +
    (kind.value === 'write'
      ? (before.value ? passage.before.length : 0) + (after.value ? passage.after.length : 0)
      : 0),
)
const included = computed(() =>
  [
    inputSize.value && inputSize.value + ' 字原稿',
    appearance.value.trim() && '外观',
    instruction.value.trim() && '描述',
    selected.value && '1 张图',
  ]
    .filter(Boolean)
    .join('、'),
)
async function discuss() {
  const source = picture.value
  picking.value = true
  try {
    const pixels = await generatedFrame(source)
    if (picture.value === source) emit('discuss', pixels)
  } catch (e) {
    error.value = e.message
  } finally {
    picking.value = false
  }
}
const host = ref(),
  note = ref(''),
  onCard = ref(null)
watch([focus, kind, () => jobs.busy], async () => {
  note.value = ''
  onCard.value = null
  await nextTick()
  if (host.value) host.value.closest('.scroll').scrollTop = 0
})
function inspect(task) {
  focus.value = task.id
  error.value = ''
}
function useCard(c) {
  appearance.value = (c.name + '，' + c.appearance).slice(0, 600)
}
</script>
<template>
  <section ref="host" class="world-lookup sketch">
    <p v-if="error || jobs.error" role="alert">{{ error || jobs.error }}</p>
    <template v-if="jobs.busy">
      <div class="row">
        <strong>{{ names[jobs.busy] }}中…</strong><span class="spacer" />
        <button v-if="!jobs.requestId" class="link" @click="jobs.refresh"><InkIcon name="arrows-clockwise" />刷新</button>
      </div>
      <p>可以先返回写作，稍后从{{ standalone ? '写作页的试画' : '配图' }}查看结果。</p>
      <button class="link" v-if="pending" @click="jobs.dismiss(pending)">取消任务</button>
    </template>
    <template v-else-if="job">
      <div class="row">
        <strong>{{ names[job.kind] }}</strong>
        <span class="spacer" />
        <button class="quiet" @click="focus = ''" :disabled="saving">返回选择</button>
      </div>
      <p v-if="job.state === 'failed'" role="alert">{{ job.result.message }}</p>
      <template v-else>
        <p class="excerpt" v-if="valid && hasText">{{ passage.text }}</p>
        <p v-else-if="!valid" class="muted">原文、选段或设定已变动，结果仅供查看。</p>
        <img v-if="picture" :src="picture" alt="试画结果" class="art" />
        <img
          v-else-if="compared && job.kind !== 'draw'"
          :src="compared"
          alt="对照图片"
          class="art small-art"
        />
        <p class="answer" v-if="job.result.text">{{ job.result.text }}</p>
        <small
          >{{ job.result.model }} · {{ (job.result.ms / 1000).toFixed(1) }} 秒
          <template v-if="job.result.tokens">
            · {{ job.kind === 'draw' ? '提示词 ' : '' }}{{ job.result.tokens }} tokens</template
          >
        </small>
        <div v-if="valid && picture" class="row">
          <button
            v-if="isChapter && passage.layout.selected >= 0"
            class="action"
            :disabled="saving"
            @click="take(true)"
          >
            采用到段后
          </button>
          <button :class="isChapter ? 'quiet' : 'action'" :disabled="saving" @click="take(false)">
            {{ standalone ? '存为图片速记' : '仅存参考图' }}
          </button>
        </div>
        <button v-if="picture" class="link" :disabled="saving || picking" @click="discuss">
          <InkIcon name="chat-text" />拿这张图问助手
        </button>
        <button
          v-if="valid && job.kind === 'write'"
          class="action rewrite"
          :disabled="saving"
          @click="rewrite"
        >
          {{ standalone ? '存为速记' : hasText ? '替换选段' : '插入光标处' }}
        </button>
        <details v-if="valid && job.kind === 'compare' && cards.length">
          <summary @click="note ||= job.result.text">记作作者私注</summary>
          <div class="strip">
            <button
              v-for="entry in cards"
              :key="entry.id"
              :aria-pressed="onCard === entry"
              @click="onCard = entry"
            >
              {{ entry.name }}
            </button>
          </div>
          <textarea aria-label="核对后的私注" rows="3" v-model="note" />
          <button class="link" :disabled="saving || !note.trim() || !onCard" @click="annotate(onCard, note)">
            确认记入{{ onCard?.name }}
          </button>
        </details>
      </template>
      <button class="quiet discard" :disabled="saving" @click="jobs.dismiss(job.id)">清除这次结果</button>
    </template>
    <template v-else>
      <div class="world-tabs">
        <button
          v-for="(name, k) in names"
          :key="k"
          v-show="k !== 'compare' || hasText"
          :aria-pressed="kind === k"
          @click="choose(k)"
        >
          {{ name }}
        </button>
        <span class="spacer" />
        <button v-if="history.length" @click="inspect(history[0])" aria-label="上次结果"><InkIcon name="clock-counter-clockwise" /></button>
      </div>
      <p v-if="passage.text.length > 3000" class="muted">请在正文中选择 3,000 字以内的片段。</p>
      <template v-else>
        <p v-if="hasText" class="excerpt">{{ passage.text }}</p>
        <textarea
          class="sketch-request"
          spellcheck="false"
          rows="2"
          v-model="instruction"
          maxlength="500"
          :placeholder="kind === 'draw' && !hasText ? '想画什么？写下人物、场景或光线…' : prompt[kind]"
          aria-label="本次要求"
        />
        <div v-if="supply" class="sketch-reference">
          <div class="strip">
            <FramePicker @frame="addFrame" @working="picking = $event" />
            <button
              type="button"
              v-for="r in choices"
              :key="r.id"
              :aria-pressed="selected === r.id"
              @click="selected = selected === r.id ? '' : r.id"
            >
              <img v-if="thumbnails[r.id] || r.url" :src="thumbnails[r.id] || r.url" alt="" />
              {{ r.title }}
            </button>
          </div>
          <img v-if="frame" class="art small-art" :src="frame" alt="将发送的参考画面" />
        </div>
        <template v-if="preview">
          <router-link to="/settings#connection" class="link"
            >连接社区以使用图文模型<InkIcon name="caret-right"
          /></router-link>
        </template>
        <p v-else-if="!online" class="muted">联网后再试，已选图片留在本机。</p>
        <p v-else-if="preparing || (ready && model === undefined && !jobs.error)" class="muted">
          正在读取可用模型…
        </p>
        <button v-else-if="!ready || jobs.error" class="link" @click="connect(true)">
          {{ account || error ? '重新连接' : '登录后使用' }}
        </button>
        <p v-else-if="!model" class="muted">
          当前服务没有提供{{ kind === 'draw' ? '试画' : '看图' }}模型。可先手动配图。
        </p>
        <form class="materials" v-else @submit.prevent="submit">
          <details>
            <summary>
              外观与场景 <small>{{ appearance ? '已附上' : '可选' }}</small>
            </summary>
            <div class="strip" v-if="cards.some((c) => c.appearance)">
              <button
                type="button"
                v-for="c in cards.filter((c) => c.appearance)"
                :key="c.id"
                @click="useCard(c)"
              >
                {{ c.name }}
              </button>
            </div>
            <textarea
              aria-label="发送的外观与场景"
              maxlength="600"
              v-model="appearance"
              rows="2"
              placeholder="只写画面里能看见的细节"
            />
          </details>
          <div v-if="kind === 'write' && (passage.before || passage.after)">
            <div class="row">
              <label v-if="passage.before"><input type="checkbox" v-model="before" />附上文</label>
              <label v-if="passage.after"><input type="checkbox" v-model="after" />附下文</label>
            </div>
            <p v-if="before" class="excerpt">{{ passage.before }}</p>
            <p v-if="after" class="excerpt">{{ passage.after }}</p>
          </div>
          <details class="model-info">
            <summary>
              <span>{{ model.model }}</span
              ><small>今日剩 {{ model.remaining }} 次</small><InkIcon name="caret-right" />
            </summary>
            <small>{{ model.provider }}</small>
            <small v-if="model.describe"
              >由 {{ jobs.tasks.vision.model }} 整理提示词 · {{ jobs.tasks.vision.provider }}</small
            >
          </details>
          <small v-if="included">发送{{ included }}</small>
          <button
            class="action"
            :disabled="
              !model.remaining ||
              loading ||
              picking ||
              (selected ? !frame : kind !== 'draw') ||
              (kind === 'draw' && !hasText && !instruction.trim() && !appearance.trim())
            "
          >
            {{ model.remaining ? actions[kind] + ' · 1 次' : '今日额度已用完' }}
          </button>
        </form>
      </template>
      <div v-if="history.length" class="past">
        <div class="row">
          <small>最近结果 · 暂存 24 小时</small><span class="spacer" />
          <button aria-label="刷新结果" class="quiet" @click="jobs.refresh"><InkIcon name="arrows-clockwise" /></button>
        </div>
        <button class="row entry" v-for="r in history" :key="r.id" @click="inspect(r)">
          {{ names[r.kind] }}<small>{{ r.state === 'failed' ? '未完成' : r.result.model }}</small>
          <span class="spacer" /><small>{{
            new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }}</small
          ><InkIcon name="caret-right" />
        </button>
      </div>
      <small v-else-if="model">结果仅自己可见，服务端暂存 24 小时。</small>
    </template>
  </section>
</template>
<style scoped>
.sketch {
  padding-bottom: 10px;
}
.sketch .sketch-request {
  width: 100%;
  min-height: 72px;
  margin: 6px 0 0;
  resize: vertical;
}
.sketch-reference {
  margin-bottom: 6px;
}
.sketch-reference .album-picker {
  display: inline-flex;
  align-items: center;
  padding: 0;
  background: transparent;
}
.sketch small {
  display: block;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.65;
}
.sketch p {
  margin: 10px 0;
}
.excerpt,
.answer {
  white-space: pre-wrap;
  font: 17px/1.85 var(--font-body);
  line-break: strict;
}
.excerpt {
  border-left: 2px solid var(--hairline);
  padding-left: 12px;
  max-height: 22dvh;
  overflow: auto;
}
.materials {
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
  margin: 12px 0;
}
.sketch summary,
.strip,
.sketch label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sketch summary {
  justify-content: space-between;
  color: var(--text-secondary);
  cursor: pointer;
  min-height: 44px;
}
.model-info summary span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
}
.model-info summary small {
  margin-left: auto;
  flex: none;
}
.model-info summary svg {
  width: 14px;
  flex: none;
}
.model-info[open] summary svg {
  transform: rotate(90deg);
}
.sketch details {
  border-top: 1px solid var(--hairline-soft);
}
.strip {
  overflow-x: auto;
  scrollbar-width: none;
  min-height: 44px;
}
.strip button {
  white-space: nowrap;
  font-size: 14px;
  background: var(--surface-workbench);
  border-radius: 6px;
  flex: none;
  padding-inline: 12px;
  max-width: 70%;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
}
.strip button[aria-pressed='true'] {
  background: var(--accent-light);
  color: var(--accent);
}
.sketch .art {
  display: block;
  margin: 10px auto;
  width: 100%;
  max-height: 34dvh;
  object-fit: contain;
  border-radius: 6px;
}
.sketch .small-art {
  max-height: 18dvh;
}
.sketch .action {
  margin-block: 4px;
  flex: 1;
}
.sketch .rewrite {
  width: 100%;
  margin-top: 16px;
}
.sketch .discard {
  display: flex;
  margin: 10px auto;
  width: 100%;
  justify-content: center;
  font-size: 14px;
}
.strip small {
  flex-shrink: 0;
}
.strip button img {
  width: 31px;
  height: 31px;
  object-fit: cover;
  vertical-align: middle;
  border-radius: 3px;
  margin-right: 4px;
}
.past {
  border-top: 1px solid var(--hairline-soft);
  margin-top: 16px;
}
.entry {
  width: 100%;
  border-bottom: 1px solid var(--hairline-soft);
}
.entry small {
  min-width: 0;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
</style>
