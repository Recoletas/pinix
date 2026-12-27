<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, defineAsyncComponent, inject, nextTick, ref, watch } from 'vue'
import { ImagePreview } from 'vant'
import { notice } from '../../shell/runtime/navigation'
import { preview, me } from '../../shell/runtime/scope'
import { previewFrame } from '../../../services/writing/sceneSketch'
import { useDiscussion } from './useDiscussion'
import FramePicker from '../art/FramePicker.vue'
import AssistantModels from '../public/AssistantModels.vue'
import TurnDetails from './TurnDetails.vue'
import { modelLabel } from '../public/useWritingModels'
import './discussion.css'

const Pictures = defineAsyncComponent(() => import('../editor/Pictures.vue'))
const FindPassage = defineAsyncComponent(() => import('../editor/FindPassage.vue'))
const props = defineProps({
  chapter: Object,
  selection: Object,
  session: Object,
  incoming: Object,
  standalone: Boolean,
  apply: Function,
  conversation: Object,
  referencesOnly: Boolean,
})
const emit = defineEmits(['sketch', 'done'])
const secret = defineModel('secret', { type: String })
const {
  here,
  nearby,
  attached,
  include,
  question,
  frame,
  quote,
  picked,
  carry,
  messages,
  lookups,
  lookup,
  pending,
  processing,
  issue,
  quota,
  requiresKey,
  lookupNotice,
  attachmentLabel,
  history,
  sending,
  allowed,
  send,
  take,
  clear,
} = props.conversation || useDiscussion(props)
const section = ref(props.referencesOnly ? 'materials' : '')
watch(section, (area) => {
  if (props.referencesOnly && !area) emit('done')
})
let methodParent = ''
function openMethods() {
  methodParent = section.value
  section.value = 'methods'
}
const picker = ref()
const previewOpen = inject('pinixSheetPreview')
watch(frame, () => {
  secret.value = ''
})
const prompt = ref()
const model = computed(() =>
  frame.value ? props.session.quota?.vision || props.session.models.selected : props.session.models.selected,
)
function answerModel(turn) {
  if (turn.provider) return turn.provider + ' · ' + turn.model
  const models = props.session.models
  const item = turn.image ? models.catalog?.vision : models.list.find((entry) => entry.model === turn.model)
  return item?.model === turn.model ? modelLabel(item) : turn.model
}
async function method(label) {
  const mention = '@' + label
  const next = question.value.includes(mention) ? question.value : mention + ' ' + question.value
  if (next.length > 1000) return notice('问题和写作方法合计最多 1,000 字')
  question.value = next
  section.value = ''
  await nextTick()
  prompt.value?.focus()
}
const insertion = ref('')
const search = ref()
const feed = ref()
let readingTop = 0
const original = props.chapter?.kind === 'chapter'
const back = computed(() => {
  if (picker.value?.back) return picker.value.back
  if (!section.value || (props.referencesOnly && section.value === 'materials')) return
  if (section.value === 'find') return () => search.value?.back()
  return () => {
    section.value =
      section.value === 'methods'
        ? methodParent
        : ['pictures', 'find'].includes(section.value)
          ? 'materials'
          : ''
  }
})
const title = computed(
  () =>
    picker.value?.title ||
    {
      find: '查前文',
      insert: '采用回复',
      materials: '本次引用',
      pictures: '选一张图',
      models: '选择模型',
      add: '添加',
      methods: '写作方法',
    }[section.value],
)
defineExpose({ back, title })
watch(
  () => props.incoming,
  (attachment) => {
    if (attachment) frame.value = attachment.image
  },
  { immediate: true },
)
watch(
  () => me.value?.id,
  (_, previous) => {
    if (previous) section.value = insertion.value = ''
  },
)
function attach(pixels) {
  frame.value = pixels
  section.value = ''
}
async function usePhoto(photo) {
  processing.value = true
  try {
    const pixels = await previewFrame(photo)
    if (section.value === 'pictures') attach(pixels)
  } catch (e) {
    notice(e.message)
  } finally {
    processing.value = false
  }
}
function sketch(kind, answer = '') {
  section.value = ''
  emit('sketch', {
    kind,
    instruction: answer.slice(0, 500),
    frame: kind === 'write' ? frame.value : '',
    omitText: !include.value,
  })
}
function edit(answer) {
  insertion.value = answer
  section.value = 'insert'
}
function askAbout(passage) {
  quote.value = passage
  section.value = ''
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    notice('已复制')
  } catch {
    notice('请长按回复复制文字')
  }
}
function review() {
  if (!props.session.models.catalog && !props.session.preparing && !preview.value && navigator.onLine)
    void props.session.prepare(false)
}
watch(
  () => props.session.partial,
  async (value) => {
    const list = feed.value
    if (!value || !list || list.scrollHeight - list.clientHeight - list.scrollTop > 42) return
    await nextTick()
    if (list === feed.value) list.scrollTop = list.scrollHeight
  },
)
watch(section, (next) => {
  if (next && feed.value) readingTop = feed.value.scrollTop
})
watch([messages, pending, section], async ([turns, running], [previous, wasSending]) => {
  await nextTick()
  const list = feed.value
  if (!list || section.value) return
  if (turns === previous && !running && !wasSending) {
    list.scrollTop = readingTop
    return
  }
  const latest = list.querySelector('.reply:last-child .answer')
  // A streamed reply should never force the reader back to the first line.
  if (wasSending && latest && !running && turns !== previous) return
  list.scrollTop = running ? list.scrollHeight : latest ? latest.offsetTop - 10 : 0
})
</script>

<template>
  <div class="discussion">
    <small v-if="issue" role="alert">{{ issue }}</small>
    <AssistantModels
      v-if="section === 'models'"
      ref="picker"
      :session="session"
      :picture="!!frame"
      @detach="frame = ''"
      @close="section = ''"
    />
    <div v-else-if="section === 'add'" class="chat-context attachment-menu">
      <button v-if="chapter" @click="sketch('draw')"><InkIcon name="palette" />{{ include ? '画这一场' : '试画' }}</button>
      <button v-if="chapter" @click="sketch('write')"><InkIcon name="pencil-line" />看图试写</button>
      <button v-if="session.models.catalog?.methods?.length" @click="openMethods">
        <InkIcon name="book-bookmark" />写作方法<InkIcon name="caret-right" />
      </button>
      <div v-if="messages.length && $slots.shortcuts" class="writing-shortcuts" @click="section = ''">
        <slot name="shortcuts" />
      </div>
      <button v-if="messages.length" @click="clear"><InkIcon name="trash" />清空对话</button>
    </div>
    <div v-else-if="section === 'methods'" class="chat-context method-list">
      <button v-for="item in session.models.catalog.methods" :key="item.label" @click="method(item.label)">
        {{ item.label }}<small>{{ item.description }}</small>
      </button>
    </div>
    <FindPassage
      v-else-if="section === 'find'"
      ref="search"
      :chapter="chapter"
      :seed="session.hasSelection && here.length <= 40 ? here : ''"
      cite
      @close="section = 'materials'"
      @choose="askAbout"
    />
    <div v-else-if="section === 'pictures'" class="chat-context">
      <FramePicker @frame="attach" @working="processing = $event" :disabled="processing" />
      <Pictures :photos="chapter.photos">
        <template #default="{ photo, url }">
          <button type="button" class="link" :disabled="!url || processing" @click="usePhoto(photo)">
            附到提问
          </button>
        </template>
      </Pictures>
    </div>
    <div v-else-if="section === 'insert'" class="insert-answer">
      <textarea rows="7" aria-label="要采用的文字" spellcheck="false" v-model="insertion" />
      <div class="row">
        <button class="subtle" @click="section = ''">取消</button>
        <button class="action" :disabled="sending || !insertion.trim()" @click="take(insertion)">
          {{ standalone ? '存为速记' : '插入光标处' }}
        </button>
      </div>
    </div>
    <div v-else-if="section === 'materials'" class="chat-context">
      <div class="material-header">
        <div class="row material-actions">
          <strong v-if="!referencesOnly">本次引用</strong>
          <button v-if="original" class="link" @click="section = 'find'">
            <InkIcon name="magnifying-glass" />{{ quote ? '更换引文' : '查前文' }}
          </button>
          <button v-if="chapter?.photos.length" @click="section = 'pictures'"><InkIcon name="image-square" />图片</button>
          <FramePicker v-else :disabled="processing" @frame="attach" @working="processing = $event" />
          <span class="spacer" />
          <button class="link" @click="section = ''">完成</button>
        </div>
        <small role="status">{{ attachmentLabel }}</small>
      </div>
      <label v-if="session.scope && !frame">
        <input type="checkbox" aria-label="查本书" v-model="lookup" :disabled="sending && !lookup" />
        <span
          >查本书<small
            >允许
            {{
              model.provider || modelLabel(model)
            }}
            查到本章为止的正文和本书设定。只发送匹配片段。每轮请求单独计量，可随时关闭。</small
          ></span
        >
      </label>
      <label v-if="here.trim()">
        <input type="checkbox" v-model="include" :disabled="here.length > 3000" />
        <span
          ><small>{{
            here.length > 3000 ? '请缩短到 3,000 字以内' : session.hasSelection ? '选中文字' : '当前段落'
          }}</small
          >{{ here }}</span
        >
      </label>
      <label v-for="item in nearby" :key="item.side">
        <input type="checkbox" v-model="attached" :value="item.side" :aria-label="'引用' + item.label" />
        <span
          ><small>{{ item.label }}</small
          >{{ item.text }}</span
        >
      </label>
      <label v-if="quote">
        <input type="checkbox" checked @change="quote = null" />
        <span
          ><small>{{ quote.title }}</small
          >{{ quote.quote }}</span
        >
      </label>
      <button v-if="frame" class="frame-reference" @click="frame = ''" aria-label="移除附图">
        <img :src="frame" alt="本次附图" width="48" /> 移除附图 <InkIcon name="x" />
      </button>
      <label v-for="(source, i) in session.evidence?.sources" :key="i">
        <input
          type="checkbox"
          v-model="picked"
          :value="i"
          :disabled="picked.length >= 6 && !picked.includes(i)"
        />
        <span
          ><small>{{ source.payload.kind === 'fact' ? '事实' : '人物所知' }}</small
          >{{ source.payload.text }}</span
        >
      </label>
      <label v-if="history.length">
        <input type="checkbox" v-model="carry" />
        <span
          >附最近 {{ history.length }} 轮问答<small v-for="(turn, index) in history" :key="index"
            >{{ turn.question }}<br />{{ turn.answer }}</small
          ></span
        >
      </label>
    </div>
    <template v-else>
      <div v-if="messages.length || pending" class="thread" ref="feed" role="log" aria-label="当前对话">
        <article class="reply" v-for="turn in messages" :key="turn.id">
          <p class="question"><InkIcon name="image-square" v-if="turn.image" />{{ turn.question }}</p>
          <p class="answer">{{ turn.answer }}</p>
          <TurnDetails
            v-if="lookups?.get(turn.id)"
            overview
            :lookup="lookups.get(turn.id)"
            :session="session"
            :turn-id="turn.id"
          />
          <div class="reply-tools">
            <details class="turn-meta">
              <summary>
                <span>{{ answerModel(turn) }}</span
                ><InkIcon name="caret-down" />
              </summary>
              <small>{{ turn.model }}</small>
              <TurnDetails :turn="turn" />
              <small v-if="turn.inputChars">输入 {{ turn.inputChars.toLocaleString() }} 字符</small>
              <small v-if="turn.elapsedMs">{{ (turn.elapsedMs / 1000).toFixed(1) }} 秒</small>
            </details>
            <button @click="copy(turn.answer)" aria-label="复制回复"><InkIcon name="copy" /></button>
            <button v-if="chapter" :disabled="sending" @click="sketch('draw', turn.answer)">
              <InkIcon name="image-square" />试画
            </button>
            <button v-if="!conversation" :disabled="sending" @click="edit(turn.answer)">
              <InkIcon name="note-pencil" />{{ standalone ? '存为速记' : '插入' }}
            </button>
          </div>
        </article>
        <template v-if="pending">
          <p class="question">{{ pending }}</p>
          <p class="answer partial" v-if="session.partial">{{ session.partial }}</p>
          <small role="status" v-else>正在回复…</small>
        </template>
      </div>
      <div v-else-if="include" class="excerpt-clip">
        <div class="row">
          <small>{{ session.hasSelection ? '选中文字' : '当前段落' }}</small>
        </div>
        <p>{{ here }}</p>
      </div>
      <div v-else class="chat-start">
        <h3>{{ frame ? '想了解画面里的什么？' : '接下来，想写什么？' }}</h3>
        <div v-if="!frame && standalone">
          <button v-if="session.models.catalog?.methods?.length" @click="openMethods">
            <InkIcon name="book-bookmark" />写作方法
          </button>
          <button @click="sketch('write')"><InkIcon name="pencil-line" />看图试写</button>
          <button @click="sketch('draw')"><InkIcon name="palette" />试画</button>
        </div>
      </div>
      <div class="chat-footer">
        <div
          v-if="
            frame ||
            attached.length ||
            quote ||
            picked.length ||
            (include && messages.length) ||
            (carry && history.length)
          "
          class="chat-refs"
        >
          <button v-if="picked.length" @click="picked = []" :disabled="sending">
            设定 {{ picked.length }} <InkIcon name="x" />
          </button>
          <button v-if="carry && history.length" @click="carry = false" :disabled="sending">
            {{ history.length }} 轮问答 <InkIcon name="x" />
          </button>
          <template v-if="frame">
            <button @click="previewOpen = true" aria-label="查看本次图片" :disabled="sending">
              <img :src="frame" alt="" />
            </button>
            <button class="detach" @click="frame = ''" aria-label="移除本次图片" :disabled="sending">
              <InkIcon name="x" />
            </button>
            <ImagePreview
              v-if="previewOpen"
              v-model:show="previewOpen"
              :images="[frame]"
              :show-index="false"
              :close-on-popstate="false"
              closeable
              teleport="body"
            />
          </template>
          <button v-if="include && messages.length" :disabled="sending" @click="include = false">
            <InkIcon name="book-open" />{{ session.hasSelection ? '选段' : '当前段' }}<InkIcon name="x" />
          </button>
          <button v-if="attached.length" :disabled="sending" @click="attached = []">
            {{ attached.length === 2 ? '上下文' : attached[0] === 'before' ? '上文' : '下文' }}<InkIcon name="x" />
          </button>
          <button v-if="quote" :disabled="sending" @click="quote = null">
            <span>{{ quote.title }}</span
            ><InkIcon name="x" />
          </button>
        </div>
        <div v-if="$slots.shortcuts && !pending && !messages.length" class="writing-shortcuts">
          <slot name="shortcuts" />
        </div>
        <small v-if="session.quota && !quota?.model">{{
          frame ? '未配置看图模型。' : '请重新选择文字模型。'
        }}</small>
        <small v-else-if="quota && !quota.remaining">今日{{ frame ? '看图' : '写作' }}额度已用完。</small>
        <small v-else-if="lookupNotice">{{ lookupNotice }}</small>
        <label v-if="requiresKey && quota.remaining" class="model-key">
          <small>{{ quota.provider }} · 只用于本次请求，经社区转发</small>
          <input
            v-model="secret"
            type="password"
            aria-label="本次密钥"
            autocomplete="off"
            placeholder="API 密钥"
            :disabled="sending"
          />
        </label>
        <form class="chat-composer" @submit.prevent="send">
          <textarea
            ref="prompt"
            v-model="question"
            rows="2"
            spellcheck="false"
            autocorrect="off"
            aria-label="问助手"
            :disabled="sending"
            :placeholder="
              frame ? '询问这张图片' : messages.length ? '继续讨论' : include ? '针对这段文字提问' : '问助手'
            "
            @focus="review"
            maxlength="1000"
          />
          <div class="composer-bar">
            <button
              type="button"
              class="add-reference"
              aria-label="添加引用或图片"
              :disabled="sending"
              @click="section = 'materials'"
            >
              <InkIcon name="plus" />
            </button>
            <button
              v-if="chapter || messages.length || session.models.catalog?.methods?.length"
              type="button"
              aria-label="更多操作"
              :disabled="sending"
              @click="section = 'add'"
            >
              <InkIcon name="dots-three" />
            </button>
            <button
              type="button"
              class="model-trigger"
              aria-label="选择模型"
              :disabled="sending"
              @click="section = 'models'"
            >
              <span>{{ modelLabel(model) || (session.preparing ? '正在连接' : '选择模型') }}</span
              ><InkIcon name="caret-down" />
            </button>
            <button
              v-if="session.sending"
              class="dispatch"
              type="button"
              aria-label="停止回复"
              @click="session.stop"
            >
              <InkIcon name="square" />
            </button>
            <router-link
              v-else-if="preview && !session.quota?.personal"
              to="/settings#connection"
              class="link"
              >连接服务</router-link
            >
            <button
              type="button"
              class="link"
              v-else-if="!session.quota"
              @click="session.prepare()"
              :disabled="session.preparing"
            >
              {{ me ? '重试' : '登录' }}
            </button>
            <button v-else type="submit" class="dispatch" :disabled="!allowed" aria-label="发送提问">
              <InkIcon name="arrow-up" />
            </button>
          </div>
        </form>
      </div>
    </template>
  </div>
</template>
