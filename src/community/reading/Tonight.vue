<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { me, preview } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import { storyContent } from '../../../community/manuscriptPrompts.mjs'
import { storyOutputLimit } from '../../platform/network/personalProvider'
import { modelLabel } from '../studio/public/useWritingModels'
import { useTrialSession } from '../studio/public/useTrialSession'
import { useAssistantBack } from '../shell/runtime/usePageViewport'
import InkIcon from '../shell/ui/InkIcon.vue'
import Sheet from '../shell/ui/Sheet.vue'
import AssistantModels from '../studio/public/AssistantModels.vue'
import { observe } from './public/readingStudy'

const props = defineProps({ ideas: Array, cues: Array })
const emit = defineEmits(['close'])
// Snapshot on opening so a feed refresh cannot overwrite the reader's edits.
const choices = props.ideas.length
  ? props.ideas
  : [
      { text: '末班船开走后，有人从售票窗下递进两枚湿硬币。' },
      { text: '奶奶上山采茶，把我托付给一只从来不肯进屋的猫。' },
      { text: '这次同学聚会，全班唯独没请当年的老师。地点却定在了她家。' },
    ]
const hint = ref(choices[0].text)
const topics = [...new Set(choices.map((choice) => choice.topic).filter(Boolean))]
const cues = props.cues
// The field is the entire request. Removing a line also unchecks its cue.
const lines = computed(() => hint.value.split('\n'))
const idea = computed(() => {
  if (lines.value.slice(1).some((line) => !cues.some((cue) => cue.text === line))) return
  return choices.find((choice) => choice.text === lines.value[0])
})
const opening = computed(() => (idea.value?.prompt ? undefined : idea.value?.text))
function toggle(text) {
  const index = lines.value.indexOf(text)
  if (index < 0) hint.value += (hint.value ? '\n' : '') + text
  else hint.value = lines.value.filter((_, i) => i !== index).join('\n')
}
function another(topic = idea.value.topic) {
  if (!idea.value) return
  const pool = choices.filter((choice) => choice.topic === topic)
  const start = pool[(pool.indexOf(idea.value) + 1) % pool.length].text
  hint.value = [start, ...lines.value.slice(1)].join('\n')
}
const form = ref()
const menu = ref(false)
const picker = ref()
const story = ref()
const saved = ref('')
const saving = ref(false)
const storage = new AbortController()
const session = reactive(useTrialSession({ matches: () => !storage.signal.aborted, task: 'story' }))
const model = computed(() => session.models.selected)
const needsKey = computed(() => session.quota?.byok && !session.quota.free)
const login = computed(() => !me.value && !model.value?.personal && !preview.value)
onMounted(() => {
  form.value.scrollIntoView({ block: 'nearest' })
  session.prepare(false)
})
onBeforeUnmount(() => storage.abort())
useAssistantBack(() => menu.value)

function stop() {
  session.stop()
  if (me.value && !model.value?.personal) void session.prepare(false)
}

// Some small models loop on an entire clause until their output limit. Stop the
// stream without spending a second turn. A normal refrain can still recur.
function stopLoop(text) {
  if (!/(.{10,64}?)\1{3}/u.test(text.replace(/\s+/gu, ''))) return false
  if (session.sending) stop()
  session.error = '同一句话连续出现多次，已停止生成。换个开头试试。'
  return true
}
watch(
  () => session.partial,
  (text) => stopLoop(text.slice(-320)),
)

async function generate() {
  if (login.value) return session.prepare()
  const start = opening.value
  const result = await session.exchange({
    kind: 'story',
    mode: 'story',
    instruction: hint.value.trim(),
    ...(start && { keepOpening: true }),
  })
  if (!result || storage.signal.aborted || stopLoop(result.text)) return
  const { title, paragraphs } = storyContent(result.text, start)
  if (!paragraphs.length || hint.value.includes(paragraphs.join(''))) {
    session.error = '没有写出新的正文。试试加一句你想看的情节。'
    return
  }
  story.value = {
    title,
    paragraphs,
    model: result.model,
    tokens: result.tokens,
  }
  observe({ generated: 1 })
  saved.value = ''
}

async function keep() {
  const { title, paragraphs, model } = story.value
  saving.value = true
  session.error = ''
  try {
    const { importDeviceBook, devicePath } = await import('../../services/reading/deviceBooks')
    const content = [title, 'AI 创作 · ' + model, ...paragraphs].join('\n')
    const file = new File([content], title + '.txt', { type: 'text/plain' })
    const book = await importDeviceBook(file, 'utf-8', { signal: storage.signal, generatedBy: model })
    if (storage.signal.aborted) return
    observe({ kept: 1 })
    saved.value = devicePath(book.id)
  } catch (error) {
    if (!storage.signal.aborted) session.error = error.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section ref="form" class="tonight-form" aria-label="定制短篇">
    <header>
      <h2>今晚想读什么？</h2>
      <button v-if="!session.sending && idea && !story" class="another" @click="another()">换个开头</button>
      <button aria-label="关闭定制短篇" :disabled="saving" @click="emit('close')">
        <InkIcon name="x" />
      </button>
    </header>
    <form @submit.prevent="generate">
      <div v-if="topics.length > 1 && idea && !story" class="topics" role="group" aria-label="选一个开头方向">
        <button v-for="topic in topics" :key="topic" type="button" :aria-pressed="idea.topic === topic"
          :disabled="session.sending" @click="idea.topic !== topic && another(topic)">{{ topic }}</button>
      </div>
      <small v-if="idea?.topic">灵感来自《{{ idea.title }}》{{ topics.length === 1 ? ' · ' + idea.topic : '' }}</small>
      <textarea
        :rows="Math.min(6, 2 + lines.length)"
        aria-label="故事要求"
        v-model="hint"
        maxlength="500"
        :disabled="session.sending || saving"
      />
      <div v-if="cues.length && !story" class="cues">
        <button
          v-for="cue in cues"
          :key="cue.name"
          type="button"
          :aria-pressed="lines.includes(cue.text)"
          :disabled="
            session.sending || (!lines.includes(cue.text) && hint.length + cue.text.length + 1 > 500)
          "
          @click="toggle(cue.text)"
        >
          <InkIcon :name="lines.includes(cue.text) ? 'check' : 'plus'" />{{ cue.name }}
        </button>
      </div>
      <div class="row">
        <div class="model">
          <button type="button" aria-label="选择模型" :disabled="session.sending" @click="menu = true">
            <span>{{ modelLabel(model) || '选择模型' }}</span
            ><InkIcon name="caret-down" />
          </button>
          <small v-if="session.quota?.personal">个人 API · 输出上限 {{ storyOutputLimit(model) }} tokens</small>
          <small v-else-if="session.quota?.model">今日剩余 {{ session.quota.remaining }} 次</small>
        </div>
        <button type="button" v-if="session.sending" class="quiet" @click="stop">停止生成</button>
        <button
          v-else
          class="action"
          :disabled="
            saving ||
            !hint.trim() ||
            session.preparing ||
            !model ||
            (!login && (!session.quota?.remaining || (needsKey && !session.secret.trim())))
          "
        >
          {{ login ? '登录后生成' : story ? '再写一篇' : '生成短篇' }}
        </button>
      </div>
      <input
        v-if="needsKey && session.quota.remaining"
        type="password"
        v-model="session.secret"
        placeholder="本次使用的 API 密钥"
        aria-label="本次密钥"
        autocomplete="off"
      />
      <small v-if="!model && !session.preparing">选择模型或添加个人 API</small>
      <small v-else-if="!session.sending">{{
        opening ? '保留第一行，只发送上面的内容。' : '仅发送上面的要求，不会发布。'
      }}</small>
      <p role="alert" v-if="session.error">{{ session.error }}</p>
    </form>
    <article
      v-if="session.sending || story"
      :style="{ fontSize: options.font + 'px', lineHeight: options.leading }"
    >
      <div v-if="session.sending" class="draft">{{ session.partial || '正在写…' }}</div>
      <template v-else>
        <h2>{{ story.title }}</h2>
        <small
          >AI 创作 · {{ story.model
          }}<template v-if="story.tokens"> · {{ story.tokens }} tokens</template></small
        >
        <p v-for="(line, i) in story.paragraphs" :key="i">{{ line }}</p>
        <footer>
          <button :disabled="saving" @click="emit('close')">{{ saved ? '收起' : '放弃' }}</button>
          <router-link class="quiet" v-if="saved" :to="saved"
            >打开已存的短篇<InkIcon name="arrow-right"
          /></router-link>
          <button class="quiet" v-else :disabled="saving" @click="keep">存到本机书架</button>
        </footer>
      </template>
    </article>
    <Sheet :show="menu" :title="picker?.title || '助手模型'" :go-back="picker?.back" @close="menu = false">
      <template v-if="picker?.back" #leading>
        <button aria-label="上一级" @click="picker.back"><InkIcon name="caret-left" /></button>
      </template>
      <AssistantModels ref="picker" v-if="menu" :session="session" @close="menu = false" />
    </Sheet>
  </section>
</template>

<style scoped>
.tonight-form {
  scroll-margin-block: 12px var(--dock-height);
  padding-block: 12px 18px;
  border-bottom: 1px solid var(--hairline-soft);
  overflow-wrap: anywhere;
}
header,
footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
h2 {
  font: 700 20px/1.45 var(--book-type);
}
header .another {
  margin-left: auto;
  color: var(--text-secondary);
  font-size: 13px;
}
header button:last-child {
  margin-right: -10px;
}
.tonight-form textarea {
  min-height: 90px;
  field-sizing: content;
  max-height: 32dvh;
  margin-top: 7px;
  resize: none;
  padding: 12px 14px;
  border-radius: 13px;
  font: 16px/1.6 var(--prose);
  background: var(--surface-workbench-input);
  border: 1px solid var(--hairline-soft);
  color: var(--text-primary);
}
.cues {
  display: flex;
  gap: 2px 14px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}
.topics { display: flex; gap: 16px; overflow: auto; margin-bottom: 12px; scrollbar-width: none; }
.topics button {
  flex: none; padding: 0; color: var(--text-secondary); font: 500 15px/1.4 var(--font-interface);
  border-bottom: 2px solid transparent;
}
.topics button[aria-pressed=true] { color: var(--text-primary); font-weight: 660; border-color: currentColor; }
.cues button {
  color: var(--text-secondary);
  font-size: 13px;
  min-height: 42px;
  gap: 4px;
}
.cues button[aria-pressed='true'] {
  color: var(--text-primary);
  font-weight: 600;
}
.cues svg {
  width: 14px;
  height: 14px;
}
.row {
  margin-bottom: 8px;
}
.model {
  min-width: 0;
}
.model button {
  max-width: 100%;
  gap: 6px;
  font-weight: 580;
  font-size: 14px;
}
.model span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.model svg {
  width: 14px;
  height: 14px;
}
small {
  display: block;
  font: 12px/1.5 var(--font-interface);
  color: var(--text-secondary);
}
article {
  font-family: var(--prose);
  padding-top: 24px;
}
article small {
  margin: 5px 0 18px;
}
article p {
  margin: 0 0 0.65em;
  text-indent: 2em;
}
.draft {
  white-space: pre-wrap;
}
footer {
  margin-top: 16px;
  font: 14px/1.4 var(--font-interface);
}
</style>
