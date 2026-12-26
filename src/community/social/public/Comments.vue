<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { api, refresh } from '../../shell/runtime/session'
import { me } from '../../shell/runtime/scope'
import { notice } from '../../shell/runtime/navigation'
import { signedIn, send } from '../../shell/runtime/actions'
import Sheet from '../../shell/ui/Sheet.vue'

const props = defineProps({
  row: Object,
  paragraph: Number,
  subject: String,
  focusComment: { type: String, default: '' },
  show: Boolean,
})
const emit = defineEmits(['close', 'closed', 'reload', 'position'])
const commentRefs = new Map()
const body = ref(''),
  reply = ref(null),
  spoilerAt = ref(''),
  quote = ref(false),
  input = ref(null),
  busy = ref(false),
  target = ref(null),
  reason = ref('')
const authorOnly = ref(false)
const items = computed(() => props.row.comments.filter((c) => c.paragraph === props.paragraph))
const byAuthor = (message) => !message.folded && message.authorId === props.row.authorId
const canFilter = computed(
  () => props.subject && items.value.some(byAuthor) && items.value.some((m) => !m.folded && !byAuthor(m)),
)
const threads = computed(() => {
  const groups = items.value
    .filter((c) => !c.reply)
    .map((c) => [c, ...items.value.filter((r) => r.reply === c.id)])
  if (!canFilter.value || !authorOnly.value) return groups
  return groups.map((group) => group.filter(byAuthor)).filter((group) => group.length)
})
const fragment = computed(() => props.row.paragraphs[props.paragraph])
watch(
  [() => props.show, () => props.focusComment],
  async ([on, focusId]) => {
    if (on) {
      target.value = null
      authorOnly.value = false
      reply.value = null
      body.value = ''
      spoilerAt.value = ''
      quote.value = false
      if (focusId) {
        await nextTick()
        commentRefs.get(focusId)?.scrollIntoView({ block: 'center' })
      }
    }
  },
  { immediate: true },
)
function close() {
  if (target.value) {
    target.value = null
    return
  }
  const visible =
    props.subject &&
    items.value.findLast((c) => {
      const element = commentRefs.get(c.id)
      if (c.folded || !element) return false
      const rect = element.getBoundingClientRect()
      const panel = element.closest('.scroll').getBoundingClientRect()
      return rect.bottom > panel.top && rect.top < panel.bottom
    })
  if (visible) emit('position', visible.id)
  emit('close')
}
function answer(comment) {
  if (!signedIn()) return
  reply.value = comment.reply ? items.value.find((m) => m.id === comment.reply) : comment
  body.value = '@' + comment.author + ' '
  nextTick(() => input.value?.focus())
}
async function post() {
  if (busy.value || !body.value.trim() || !signedIn()) return
  busy.value = true
  try {
    await api('/comments', {
      id: props.row.id,
      version: reply.value?.sourceVersion || props.row.version,
      chapter: props.row.chapter,
      paragraph: reply.value ? reply.value.sourceParagraph : props.paragraph,
      reply: reply.value?.id || null,
      text: body.value.trim(),
      quote: quote.value,
      spoilerAt: spoilerAt.value,
    })
    body.value = ''
    reply.value = null
    spoilerAt.value = ''
    quote.value = false
    emit('reload')
    await refresh()
  } catch (e) {
    notice(e.message)
  } finally {
    busy.value = false
  }
}
async function moderate(action) {
  const comment = target.value
  const res =
    action === 'report'
      ? await send('/report', { id: props.row.id, comment: comment.id, reason: reason.value }, '已提交举报')
      : action === 'block'
        ? await send('/block', { type: 'author', id: comment.authorId, active: true }, '已屏蔽')
        : await send('/comments/hide', { id: comment.id }, '已隐藏评论')
  if (res) {
    target.value = null
    reason.value = ''
    emit('reload')
  }
}
</script>
<template>
  <Sheet
    :show="props.show"
    stretch
    :title="target ? '管理评论' : fragment ? '段评' : '讨论'"
    @close="close"
    @closed="emit('closed')"
  >
    <template #heading v-if="!target && canFilter">
      <button class="author-filter" :aria-pressed="authorOnly" @click="authorOnly = !authorOnly">
        {{ authorOnly ? '看全部' : '只看楼主' }}
      </button>
    </template>
    <template v-if="target">
      <form class="stack" @submit.prevent="moderate('report')">
        <button
          type="button"
          v-if="[target.authorId, props.row.authorId].includes(me?.id) || me?.moderator"
          @click="moderate('hide')"
        >
          隐藏评论
        </button>
        <button type="button" v-if="target.authorId !== me?.id" @click="moderate('block')">
          屏蔽 {{ target.author }}
        </button>
        <textarea v-model.trim="reason" maxlength="500" placeholder="举报原因" required></textarea>
        <button class="action">提交举报</button>
      </form>
    </template>
    <template v-else>
      <h3 v-if="subject" class="subject">{{ subject }}</h3>
      <section v-if="!threads.length" class="quiet">还没有人留言。</section>
      <section v-for="thread in threads" :key="thread[0].id" class="thread">
        <div
          v-for="msg in thread"
          :key="msg.id"
          :ref="(el) => (el ? commentRefs.set(msg.id, el) : commentRefs.delete(msg.id))"
          :class="{ reply: msg.reply && thread[0] !== msg, focused: props.focusComment === msg.id }"
        >
          <div v-if="msg.folded" class="quiet folded">涉及未读章节，已折叠</div>
          <template v-else>
            <div class="row">
              <router-link :to="'/profile/' + msg.authorId" class="muted"
                >{{ msg.author }}<small v-if="subject && byAuthor(msg)">楼主</small></router-link
              >
              <button aria-label="管理评论" @click="signedIn() && (target = msg)"><InkIcon name="dots-three" /></button>
            </div>
            <blockquote v-if="msg.quote">{{ fragment }}</blockquote>
            <p>{{ msg.text }}</p>
            <button class="quiet" @click="answer(msg)"><InkIcon name="arrow-bend-down-right" />回复</button>
          </template>
        </div>
      </section>
    </template>
    <template #footer v-if="!target">
      <form class="compose" @submit.prevent="post">
        <div class="row quiet">
          <button
            v-if="reply"
            type="button"
            @click="
              () => {
                reply = null
                body = ''
              }
            "
          >
            回复 {{ reply.author }} <InkIcon name="x" />
          </button>
          <label v-else-if="fragment"><input type="checkbox" v-model="quote" /> 引用原句</label>
          <span v-else-if="!subject">可用 @ 提醒读者</span>
          <select
            class="simple"
            v-if="props.row.chapters.length > 1"
            v-model="spoilerAt"
            aria-label="剧透标记"
          >
            <option value="">无后文剧透</option>
            <option v-for="(c, i) in props.row.chapters" :value="c.id" :key="c.id">
              涉及第 {{ i + 1 }} 章
            </option>
          </select>
        </div>
        <div class="row">
          <button v-if="!me" type="button" class="subtle" @click="signedIn">登录后留言</button>
          <textarea
            v-else
            ref="input"
            v-model="body"
            rows="1"
            maxlength="3000"
            required
            placeholder="写下你的想法…"
          ></textarea>
          <button v-if="me" type="submit" class="action" aria-label="发送" :disabled="busy || !body.trim()">
            <InkIcon name="arrow-up" />
          </button>
        </div>
      </form>
    </template>
  </Sheet>
</template>
<style scoped>
.author-filter {
  width: auto;
  font-size: 14px;
  color: var(--text-secondary);
  flex: none;
}
.thread .muted small {
  display: inline;
  margin-left: 7px;
  font-size: 12px;
}
.subject {
  font: 600 18px/1.5 var(--book-type);
  margin: 6px 0 14px;
}
.compose .row:empty {
  display: none;
}
.thread {
  border-bottom: 1px solid var(--hairline-soft);
  padding-right: 5px;
}
.thread p {
  white-space: pre-line;
  line-height: 1.7;
}
.reply {
  margin-left: 22px;
}
.focused {
  background: var(--accent-light);
  border-radius: var(--control-radius);
  padding: 6px 8px;
  margin-inline: -8px;
}
.thread svg,
.compose svg {
  width: 16px;
}
.thread blockquote {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 5px 0 12px;
  border-left: 2px solid var(--border);
  padding-left: 12px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
.folded {
  padding: 14px 0;
}
.compose {
  border-top: 1px solid var(--hairline-soft);
  margin-top: 10px;
}
.compose textarea {
  min-height: 44px;
  max-height: 20dvh;
  field-sizing: content;
  font-size: 16px;
  flex: 1;
  resize: none;
}
.compose .action {
  padding: 0;
  border-radius: 100%;
}
.compose .row {
  min-height: 44px;
}
.compose .simple {
  max-width: 52%;
}
</style>
