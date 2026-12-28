<script setup>
import { computed, ref, watchEffect } from 'vue'
import { useDockTurn } from './useDockTurn'
import DockSheets from './DockSheets.vue'
import TurnDetails from './TurnDetails.vue'
import { diffChars } from 'diff'
import ProposedText from './ProposedText.vue'
import { modelLabel } from '../public/useWritingModels'
import InkIcon from '../../shell/ui/InkIcon.vue'
import '../world/worldLookup.css'
const props = defineProps({
  chapter: Object,
  selection: Object,
  intent: Object,
  selected: Boolean,
  matches: Function,
  apply: Function,
  photos: Function,
  jump: Function,
  changed: Boolean,
  moved: Boolean,
  open: Boolean,
})
const emit = defineEmits(['fold', 'dismiss', 'locate', 'restart', 'reveal'])
const turn = useDockTurn(props, emit)
const {
  trial, session, chat, ask, quota, keyNeeded, busy, typing, composing, field, reply, hasWork,
  detached, editMode, panel, prompt, canSend, canApply, restart, begin, fold, goBack, openPanel,
  sourceLabel, cited, problem, followEdit, rewriteWithReply, followSuggestion, send, discard,
} = turn
const output = ref()
const overflow = ref(false),
  short = ref(false)
const scope = computed(() => {
  if (detached.value) return '原引用'
  if (ask.value) {
    const name = chat.include ? (session.hasSelection ? '选段' : '本段') : '引用'
    const count =
      chat.attached.length +
      chat.picked.length +
      Number(!!chat.quote) +
      Number(!!chat.frame) +
      Number(chat.carry && chat.history.length > 0)
    return (session.lookup && !chat.frame ? '查本书' : name) + (count ? ' +' + count : '')
  }
  const continuing = session.mode === 'continue'
  const before = session.before && !!session.excerpt?.before
  const after = session.after && !!session.excerpt?.after
  const name = continuing ? (before ? '上文' : '引用') : session.hasSelection ? '选段' : '本段'
  const count = session.marked.length + Number(after) + Number(!continuing && before)
  return name + (count ? ' +' + count : '')
})
const adoption = computed(() => (session.mode === 'rewrite' ? '替换选段' : '插入正文'))
const showResult = computed(() => !typing.value && !!reply.value)
const question = computed(() =>
  ask.value ? chat.pending || chat.reply?.question : session.instruction.trim() || session.hint,
)
const modelName = computed(
  () => modelLabel(quota.value || session.models.selected) || (session.preparing ? '读取模型…' : '选择模型'),
)
const actionLabel = computed(() =>
  ask.value ? '提问' : session.checking ? '核对' : session.mode === 'rewrite' ? '微调' : '接写',
)
const placeholder = computed(() => {
  if (!ask.value) return session.hint
  if (chat.reply) return '继续问…'
  if (session.hasSelection) return '想问这段的哪一处？'
  return session.lookup ? '问问这段，或查前文…' : '想问助手什么？'
})
const changes = computed(() => {
  if (session.mode !== 'rewrite' || !session.candidate || !session.excerpt) return
  return diffChars(session.excerpt.text, session.candidate.text, { maxEditLength: 512 })
})
watchEffect(
  (cleanup) => {
    const root = output.value?.closest('.manuscript-page')
    const input = root?.querySelector('.writing-input')
    if (!props.open || !input) return
    const el = output.value
    const measure = () => {
      const line = parseFloat(getComputedStyle(input).lineHeight)
      short.value = root.clientHeight < 60 + 48 + 44 + line * 4 + 76
      overflow.value = !short.value && el.scrollHeight > el.clientHeight + 1
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    observer.observe(el)
    measure()
    cleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)
const revision = computed(() => showResult.value && canApply.value && changes.value)
defineExpose({ prompt, fold, goBack, hasWork, busy, panel, applying: trial.applying, revision })
</script>
<template>
  <section v-show="open" :inert="!!panel" aria-label="随文助手" class="manuscript-dock" @keydown.esc.prevent.stop="goBack">
    <div v-if="(showResult || busy) && question" class="question">
      <InkIcon class="answer-mark" name="chat-teardrop-text" /><span>{{ question }}</span>
      <button v-if="showResult" aria-label="收起助手" @click="fold"><InkIcon name="caret-down" /></button>
    </div>
    <p v-if="problem" class="dock-warning" role="alert">{{ problem }}</p>
    <p v-if="showResult" ref="output" class="dock-reply" :class="{ condensed: short }" aria-live="polite">
      <ProposedText v-if="changes" :parts="changes" />
      <template v-else>{{ reply }}</template>
    </p>
    <TurnDetails v-if="showResult && !panel && !short && !busy && cited?.lookup" compact overview
      :lookup="cited.lookup" :session="session" :turn-id="cited.id" />
    <div v-if="busy" class="inline-actions">
      <button aria-label="收起助手" @click="fold"><InkIcon name="caret-down" /></button>
      <span class="spacer" role="status">{{
        session.applying ? '正在保存…' : session.status || '正在回复…'
      }}</span>
      <button
        v-if="session.sending && ask && session.lookup && !chat.frame"
        class="link"
        @click="session.lookup = false"
      >关闭查书</button>
      <button v-if="session.sending" aria-label="停止回复" @click="session.stop">
        <InkIcon name="square" />
      </button>
    </div>
    <div v-else-if="showResult && detached" class="inline-actions">
      <button aria-label="放弃本次建议" @click="discard"><InkIcon name="x" /></button>
      <span v-if="changed" class="quiet">原文已改</span>
      <button v-else class="link" @click="emit('locate')">回到原句</button>
      <button class="grow" @click="restart()">用新位置</button>
      <button v-if="cited" aria-label="查看本次引用" @click="openPanel('cited')">{{ sourceLabel }}</button>
      <button @click="openPanel('snapshot')" aria-label="查看回复">
        <InkIcon name="arrows-out-simple" />
      </button>
    </div>
    <div v-else-if="showResult" class="inline-actions">
      <button aria-label="放弃建议" @click="discard"><InkIcon name="x" /></button>
      <button v-if="ask" class="grow" @click="begin('ask')">追问</button>
      <button v-else-if="!session.checking" class="grow" @click="typing = true">再改</button>
      <span v-else class="spacer" />
      <button v-if="ask && followEdit" class="grow" @click="followSuggestion">照此微调</button>
      <button v-if="cited" aria-label="查看本次引用" @click="openPanel('cited')">{{ sourceLabel }}</button>
      <button v-if="ask || session.checking" class="link" @click="openPanel('full')">
        {{ short || overflow || session.checking ? '查看回复' : '展开讨论' }}
      </button>
      <template v-else>
        <button class="link" @click="openPanel('compare')">{{ short ? '查看建议' : '对照修改' }}</button>
        <button
          v-if="!short && !overflow && (session.mode !== 'rewrite' || changes)"
          class="accept"
          :disabled="!canApply"
          @click="session.adopt"
        >
          <InkIcon name="check" />{{ adoption }}
        </button>
      </template>
    </div>
    <form v-else-if="typing" @submit.prevent="send">
      <button
        v-if="rewriteWithReply && followEdit && session.mode === 'rewrite'"
        class="follow-edit"
        type="button"
        @click="rewriteWithReply = false"
      >
        参考上一答<InkIcon name="x" />
      </button>
      <label v-if="keyNeeded && quota.remaining" class="row secure">
        本次密钥<input v-model="session.secret" type="password" autocomplete="off" aria-label="本次密钥" />
      </label>
      <div class="inline-actions compose-tools">
        <button type="button" class="mode" aria-label="助手操作" :disabled="composing" @click="typing = false">
          <InkIcon name="chat-teardrop-text-duotone" />{{ actionLabel }}<InkIcon name="caret-down" />
        </button>
        <button
          type="button"
          aria-label="本次引用"
          :disabled="!session.ready"
          class="scope"
          @click="openPanel('refs')"
        >
          <InkIcon name="paperclip" />{{ scope }}
        </button>
        <button
          type="button"
          class="model"
          aria-label="选择模型"
          :title="modelName"
          @click="openPanel('model')"
        >
          <span>{{ modelName }}</span><InkIcon name="caret-right" />
        </button>
        <button type="button" aria-label="收起助手" @click="fold"><InkIcon name="caret-down" /></button>
      </div>
      <div class="inline-actions compose">
        <textarea
          v-model="field"
          rows="1"
          @compositionstart="composing = true"
          @compositionend="composing = false"
          ref="prompt"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          :aria-label="ask ? '问助手' : '助手要求'"
          :maxlength="ask ? 1000 : 500"
          :placeholder="placeholder"
        />
        <button v-if="detached" type="button" class="link retarget" :disabled="composing" @click="restart()">
          {{ selected ? '用选段' : ask || session.checking ? '用本段' : '从此接写' }}
        </button>
        <button
          v-else
          type="submit"
          class="send"
          :aria-label="ask ? '发送提问' : '发送试写'"
          :disabled="!canSend"
        >
          <InkIcon name="arrow-up" />
        </button>
      </div>
    </form>
    <div v-else class="inline-actions intents">
      <button aria-label="收起助手" @click="fold"><InkIcon name="caret-down" /></button>
      <button class="grow" @click="begin('ask')"><InkIcon name="chat-teardrop-text" />问一句</button>
      <button class="grow" :disabled="!session.ready" @click="begin(editMode)">
        <InkIcon name="pencil-line" />{{ selected ? '微调' : '接写' }}
      </button>
      <button
        v-if="chapter.kind === 'chapter'"
        class="grow"
        :disabled="!session.ready"
        @click="begin('check')"
      >
        <InkIcon name="list-checks" />核对
      </button>
      <button aria-label="展开助手" @click="detached ? restart('full') : openPanel('full')">
        <InkIcon name="arrows-out-simple" />
      </button>
    </div>
  </section>
  <DockSheets :turn="turn" :changes="changes" v-bind="{ chapter, selection, matches, apply, jump, photos }" />
</template>
<style scoped>
.manuscript-dock {
  flex: none;
  overflow: auto;
  max-height: min(46%, max(96px, calc(100% - 68px - var(--writing-size) * var(--writing-leading) * 3)));
  overscroll-behavior: contain;
  border-top: 1px solid var(--hairline-soft);
  box-shadow: 0 -5px 20px rgb(0 0 0 / 3%);
  scroll-padding-block: 6px;
  background: var(--surface-workbench);
  scrollbar-width: none;
  color: var(--text-secondary);
  font-size: 14px;
}
.inline-actions {
  display: flex;
  align-items: center;
  padding: 1px 5px;
  min-height: 47px;
}
.inline-actions button {
  min-height: 48px;
  min-width: 48px;
}
.inline-actions button[aria-label='查看本次引用'],
.inline-actions button.link {
  padding-inline: 9px;
}
.inline-actions button.link {
  margin-inline-end: 4px;
}
.follow-edit {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 var(--gutter);
  font-size: 13px;
  min-height: 36px;
}
.follow-edit svg {
  width: 14px;
  height: 14px;
}
.dock-reply {
  text-wrap: pretty;
}
.inline-actions .grow {
  flex: 1;
  color: var(--text-primary);
  white-space: nowrap;
}
.inline-actions .retarget {
  font-size: 13px;
  white-space: nowrap;
}
.inline-actions .scope {
  flex: none;
  color: var(--accent);
  font-size: 13px;
  padding: 0 6px;
  gap: 4px;
}
.manuscript-dock .intents {
  padding-block: 5px 3px;
  color: var(--text-primary);
}
.intents .grow {
  gap: 6px;
  padding-inline: 2px;
  font-weight: 500;
}
.intents .grow svg {
  width: 20px;
  height: 20px;
}
.manuscript-dock .inline-actions button:active {
  background: var(--accent-light);
  border-radius: 10px;
}
.compose-tools {
  padding: 0 4px 0 max(9px, var(--gutter) - 6px);
  min-height: 44px;
  font-size: 13px;
  white-space: nowrap;
}
.compose-tools button {
  gap: 4px;
  flex: none;
  padding: 0 6px;
}
.compose-tools .mode {
  font-weight: 610;
  color: var(--text-primary);
  margin-right: 6px;
}
.compose-tools .mode svg:last-child,
.compose-tools .model svg {
  width: 13px;
  height: 13px;
  color: var(--text-secondary);
}
@media (max-width: 364px) {
  .compose-tools .mode svg:first-child { display: none; }
  .compose-tools .mode { margin-right: 1px; }
}
.compose-tools .scope svg {
  width: 18px;
  height: 18px;
}
.compose-tools .model {
  flex: 0 1 auto;
  min-width: 60px;
  margin-left: auto;
  font-size: 13px;
  padding-inline: 8px;
  font-weight: 500;
  color: var(--text-primary);
}
.model span,
.question span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.compose-tools > button:last-child svg {
  width: 18px;
}
.compose {
  margin: 0 max(12px, var(--gutter) - 5px) 10px;
  background: var(--paper-fold);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 4%, transparent);
  padding: 0 1px 0 14px;
  border-radius: 19px;
  transition: box-shadow var(--ink-press), background var(--ink-press);
}
.compose:focus-within {
  background: var(--surface-workbench);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 22%, transparent), 0 2px 9px rgb(0 0 0 / 4%);
}
.compose .send {
  position: relative;
  color: var(--surface-workbench);
  isolation: isolate;
}
.compose .send::before {
  content: '';
  position: absolute;
  inset: 7px;
  z-index: -1;
  border-radius: 50%;
  background: var(--text-primary);
}
.compose .send:disabled {
  opacity: 1;
  color: var(--text-secondary);
}
.compose .send:disabled::before {
  background: var(--accent-light);
}
.compose .send svg {
  width: 19px;
}
.question .answer-mark {
  color: var(--surface-workbench);
  background: var(--text-primary);
  border-radius: 8px;
  width: 26px;
  height: 26px;
  padding: 4px;
}
.inline-actions .accept {
  font-weight: 550;
  padding: 0 9px;
  color: var(--text-primary);
  gap: 3px;
}
.accept svg {
  width: 16px;
}
.question {
  display: flex;
  align-items: center;
  min-height: 42px;
  padding-inline: var(--gutter) 4px;
  gap: 9px;
  font-size: 13px;
}
.question span {
  flex: 1;
}
@media (max-width: 354px) {
  .intents .grow {
    gap: 4px;
    font-size: 13px;
  }
  .intents .grow svg {
    width: 15px;
  }
}
@media (max-height: 460px) {
  .compose {
    margin-bottom: 3px;
  }
}
.inline-actions textarea {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  field-sizing: content;
  max-height: min(86px, 15dvh);
  overflow: auto;
  resize: none;
  padding: 7px 4px;
  color: var(--text-primary);
  font: 16px/24px var(--font-interface);
  border: 0;
  background: transparent;
}
.inline-actions textarea:focus-visible {
  outline: 0;
}
.inline-actions textarea::placeholder {
  color: var(--text-muted);
}
.dock-reply,
.dock-warning {
  padding: 9px var(--gutter) 0;
  line-height: 1.65;
  color: var(--text-primary);
}
.dock-reply {
  font: 460 15px/1.75 var(--font-interface);
  white-space: pre-wrap;
  text-wrap: pretty;
  padding-top: 0;
  max-height: 5.25em;
  overflow-y: auto;
  overscroll-behavior: contain;
}
@media (min-width: 355px) {
  .question + .dock-reply {
    padding-left: calc(var(--gutter) + 35px);
  }
}
.dock-reply.condensed {
  display: none;
}
.dock-warning {
  font-size: 13px;
  color: var(--text-secondary);
  max-height: 4.2em;
  overflow: auto;
}
.secure {
  padding: 6px 14px 0;
  white-space: nowrap;
}
</style>
