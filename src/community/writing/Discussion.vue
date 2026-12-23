<script setup>
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import {
  ArrowUp,
  BookOpen,
  ChevronRight,
  Copy,
  ImagePlus,
  MessageSquareText,
  NotebookPen,
  PenLine,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-vue-next'
import { notice, preview, me } from '../state'
import { previewFrame } from '../../services/writing/sceneSketch'
import { useDiscussion } from './useDiscussion'
import FramePicker from './FramePicker.vue'
import './discussion.css'

const Pictures = defineAsyncComponent(() => import('./Pictures.vue'))
const FindPassage = defineAsyncComponent(() => import('./FindPassage.vue'))
const props = defineProps({
  chapter: Object,
  selection: Object,
  session: Object,
  incoming: Object,
  standalone: Boolean,
  apply: Function,
})
const emit = defineEmits(['sketch'])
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
  pending,
  processing,
  issue,
  loading,
  quota,
  requiresKey,
  history,
  sending,
  allowed,
  send,
  take,
  clear,
} = useDiscussion(props)
const section = ref('')
const insertion = ref('')
const search = ref()
const feed = ref()
const original = props.chapter?.kind === 'chapter'
const back = computed(() => {
  if (!section.value) return
  if (section.value === 'find') return () => search.value?.back()
  return () => {
    section.value = ''
  }
})
defineExpose({ back, section })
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
  if (!props.session.quota && !props.session.preparing && !preview.value && navigator.onLine)
    void props.session.prepare(false)
}
watch([messages, pending, section], async () => {
  await nextTick()
  const list = feed.value
  if (!list || section.value) return
  const latest = list.querySelector('.reply:last-child .answer')
  list.scrollTop = pending.value ? list.scrollHeight : latest ? latest.offsetTop - 10 : 0
})
</script>

<template>
  <div class="discussion">
    <small v-if="issue" role="alert">{{ issue }}</small>
    <FindPassage
      v-if="section === 'find'"
      ref="search"
      :chapter="chapter"
      :seed="session.hasSelection && here.length <= 40 ? here : ''"
      cite
      @close="section = ''"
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
      <div class="row">
        <strong>本次引用</strong><span class="spacer" />
        <button class="link" @click="section = ''">完成</button>
      </div>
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
      <button v-if="original" class="link" @click="section = 'find'">
        <Search />{{ quote ? '更换引文' : '查前文' }}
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
        <span>附最近 {{ history.length }} 轮问答<small>不再附上之前的原文和图片</small></span>
      </label>
      <small v-if="quota">{{ quota.model }} · {{ quota.provider }} · 今日剩 {{ quota.remaining }} 次</small>
      <button v-if="messages.length" class="quiet" @click="clear"><Trash2 />清空对话</button>
    </div>
    <template v-else>
      <div class="thread" ref="feed" role="log" aria-label="当前对话">
        <div v-if="!messages.length && !pending && !loading" class="opening">
          <p v-if="include" class="reference-line">{{ here }}</p>
          <template v-else>
            <MessageSquareText />
            <p>想从哪里写起？</p>
          </template>
          <div v-if="chapter" class="chat-actions">
            <button v-if="original" @click="section = 'find'"><Search />查前文</button>
            <button @click="sketch('draw')"><ImagePlus />{{ include ? '画这一场' : '试画' }}</button>
            <button @click="sketch('write')"><PenLine />看图试写</button>
          </div>
        </div>
        <article class="reply" v-for="turn in messages" :key="turn.id">
          <p class="question"><ImagePlus v-if="turn.image" />{{ turn.question }}</p>
          <p class="answer">{{ turn.answer }}</p>
          <div class="reply-tools">
            <small :title="turn.model">{{
              turn.tokens ? turn.tokens.toLocaleString() + ' tokens' : turn.model
            }}</small>
            <button @click="copy(turn.answer)" aria-label="复制回复"><Copy /></button>
            <button v-if="chapter" :disabled="sending" @click="sketch('draw', turn.answer)">
              <ImagePlus />试画
            </button>
            <button :disabled="sending" @click="edit(turn.answer)">
              <NotebookPen />{{ standalone ? '存为速记' : '插入' }}
            </button>
          </div>
        </article>
        <template v-if="pending">
          <p class="question">{{ pending }}</p>
          <small role="status">正在回复…</small>
        </template>
      </div>
      <div class="chat-footer">
        <div
          class="chat-refs"
          v-if="
            here.trim() || nearby.length || quote || history.length || frame || original || messages.length
          "
        >
          <button v-if="frame" @click="frame = ''" aria-label="移除本次图片" :disabled="sending">
            <img :src="frame" alt="本次图片" /><X />
          </button>
          <button v-if="include" :disabled="sending" @click="include = false">
            <BookOpen />{{ session.hasSelection ? '选段' : '当前段' }}<X />
          </button>
          <button v-if="attached.length" :disabled="sending" @click="attached = []">
            {{ attached.length === 2 ? '上下文' : attached[0] === 'before' ? '上文' : '下文' }}<X />
          </button>
          <button v-if="quote" :disabled="sending" @click="quote = null">
            <span>{{ quote.title }}</span
            ><X />
          </button>
          <button class="link" @click="section = 'materials'" :disabled="sending">
            {{ picked.length ? '设定 ' + picked.length : '引用' }}
            {{ carry && history.length ? '· ' + history.length + ' 轮' : '' }}<ChevronRight />
          </button>
        </div>
        <small v-if="session.quota && !quota?.model">当前服务未配置{{ frame ? '看图' : '写作' }}模型。</small>
        <small v-else-if="quota && !quota.remaining">今日{{ frame ? '看图' : '写作' }}额度已用完。</small>
        <input
          v-else-if="requiresKey"
          v-model="secret"
          type="password"
          aria-label="本次密钥"
          autocomplete="off"
          placeholder="本次使用的 API 密钥"
          :disabled="sending"
        />
        <form class="chat-composer" @submit.prevent="send">
          <textarea
            v-model="question"
            rows="2"
            spellcheck="false"
            autocorrect="off"
            aria-label="问助手"
            :disabled="sending"
            :placeholder="
              frame ? '想问问这张图里的什么？' : messages.length ? '继续聊…' : '说说你的想法，或附一张图…'
            "
            @focus="review"
            maxlength="1000"
          />
          <div class="row">
            <button
              v-if="chapter?.photos.length"
              type="button"
              class="select-frame"
              :disabled="sending"
              @click="section = 'pictures'"
            >
              <ImagePlus />图片
            </button>
            <FramePicker v-else :disabled="sending" @frame="attach" @working="processing = $event"
              ><span>图片</span></FramePicker
            >
            <button
              v-if="session.sending"
              class="dispatch"
              type="button"
              aria-label="停止回复"
              @click="session.stop"
            >
              <Square />
            </button>
            <router-link v-else-if="preview" to="/settings#connection" class="link">连接社区</router-link>
            <button
              type="button"
              class="link"
              v-else-if="!session.quota"
              @click="session.prepare()"
              :disabled="session.preparing"
            >
              {{ session.preparing ? '正在连接…' : me ? '连接助手' : '登录后提问' }}
            </button>
            <template v-else>
              <button
                type="button"
                class="quota"
                @click="section = 'materials'"
                :disabled="sending"
                aria-label="查看本次引用和模型"
              >
                <span>{{ quota?.model || (frame ? '看图' : '写作') }}</span>
              </button>
              <button type="submit" class="dispatch" :disabled="!allowed" aria-label="发送提问">
                <ArrowUp />
              </button>
            </template>
          </div>
        </form>
      </div>
    </template>
  </div>
</template>
