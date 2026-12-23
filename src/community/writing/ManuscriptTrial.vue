<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ArrowUpRight, ChevronRight, ChevronDown, BookOpenCheck } from 'lucide-vue-next'
import { preview } from '../state'
import { claimText } from '../../services/writing/worldEvidence'
import { useManuscriptTrial } from './useManuscriptTrial'
import Discussion from './Discussion.vue'
import AssistantModels from './AssistantModels.vue'
import { modelLabel } from '../useWritingModels'
import './worldLookup.css'

const props = defineProps({
  chapter: { type: Object, required: true },
  selection: { type: Object, required: true },
  matches: Function,
  apply: Function,
  jump: Function,
  standalone: Boolean,
  incoming: Object,
})
const emit = defineEmits(['sketch'])
const trial = useManuscriptTrial(props)
const session = reactive(trial)
const discussion = ref()
const {
  hasSelection,
  ready,
  mode,
  checking,
  excerpt,
  evidence,
  marked,
  quota,
  candidate,
  hint,
  before,
  after,
  sending,
  preparing,
  applying,
  instruction,
  secret,
  error,
  choose,
  prepare,
  stop,
  generate,
  adopt,
  reveal,
} = trial
const choosing = ref(false)
const picker = ref()
const back = computed(() =>
  choosing.value
    ? picker.value?.back ||
      (() => {
        choosing.value = false
      })
    : discussion.value?.back || session.back,
)
const labels = computed(() => ({
  ask: '讨论',
  ...(hasSelection && { rewrite: '微调选段' }),
  continue: '试写下文',
  ...(props.chapter.kind === 'chapter' && { check: '核对设定' }),
}))
const findings = { contradiction: '明确矛盾', character: '性格疑点', insufficient: '证据不足' }
const title = computed(() =>
  candidate.value
    ? checking.value
      ? '核对结果'
      : '试写对照'
    : picker.value?.title || discussion.value?.title || '助手',
)
defineExpose({ title, back })
const host = ref(null)
const online = computed(() => quota.value?.provider && quota.value?.model)
const requiresKey = computed(() => quota.value?.byok && !quota.value.free)
const selected = computed(() => (mode.value === 'continue' ? '已写文字' : '核对原文'))
const materials = computed(() =>
  evidence.value.sources
    .map((source, i) => ({
      source,
      i,
      issue: checking.value ? evidence.value.issues.find((item) => item.source === source) : null,
    }))
    .sort((a, b) => Number(!!b.issue) - Number(!!a.issue)),
)
const enabled = computed(
  () =>
    ready.value &&
    online.value &&
    quota.value.remaining &&
    !sending.value &&
    (!requiresKey.value || secret.value.trim()) &&
    (!checking.value || (excerpt.value.text.trim() && marked.value.length)),
)
watch([candidate, error, mode], async () => {
  await nextTick()
  if (host.value) host.value.parentElement.scrollTop = 0
})
</script>
<template>
  <section ref="host" class="world-lookup writing-trial" :class="{ talking: mode === 'ask' }">
    <p role="alert" v-if="error">{{ error }}</p>
    <p v-if="!ready && !error" class="muted">正在准备助手…</p>
    <AssistantModels v-if="choosing" ref="picker" :session="session" @close="choosing = false" />
    <template v-else-if="ready && candidate">
      <template v-if="checking">
        <p v-if="!candidate.findings.length" class="muted">所选材料中没有发现新的疑点。</p>
        <article class="world-block" v-for="(item, i) in candidate.findings" :key="i">
          <h3>模型判断 · {{ findings[item.kind] }}</h3>
          <p>「{{ item.quote }}」</p>
          <p v-if="item.kind !== 'contradiction'">{{ item.reason }}</p>
          <button class="source-line" v-if="item.basis" @click="reveal(candidate.sources[item.basis - 1])">
            <span
              >{{ candidate.sources[item.basis - 1].payload.text }} ·
              {{ candidate.sources[item.basis - 1].passage.title }}<br />{{
                candidate.sources[item.basis - 1].passage.quote
              }}</span
            ><ArrowUpRight />
          </button>
        </article>
      </template>
      <template v-else>
        <small>{{ mode === 'rewrite' ? '原文' : '插入位置' }}</small>
        <p class="trial-text original">
          {{ mode === 'rewrite' ? excerpt.text : (excerpt.before + excerpt.text).slice(-76)
          }}<template v-if="mode === 'continue'"><b>│</b>{{ excerpt.after.slice(0, 76) }}</template>
        </p>
        <small>{{ mode === 'rewrite' ? '微调后' : '新增文字' }}</small>
        <p class="trial-text">{{ candidate.text }}</p>
      </template>
      <small v-if="candidate.tokens">用量 {{ candidate.tokens.toLocaleString() }}</small>
      <div class="trial-actions">
        <button class="subtle" @click="back" :disabled="applying">{{ checking ? '返回' : '放弃' }}</button>
        <button v-if="!checking" class="action" :disabled="applying" @click="adopt">
          {{ mode === 'rewrite' ? '替换选段' : '插入正文' }}
        </button>
      </div>
    </template>
    <template v-else-if="ready">
      <div v-if="mode !== 'ask'" class="world-tabs">
        <template v-for="(label, key) in labels" :key="key">
          <button :aria-pressed="mode === key" :disabled="sending" @click="choose(key)">
            {{ label }}
          </button>
        </template>
      </div>
      <form v-if="mode !== 'ask' && excerpt" @submit.prevent="generate" class="stack">
        <p v-if="excerpt.text && excerpt.text.length <= 72" class="trial-text caret">
          {{ excerpt.text }}<b v-if="mode === 'continue'">│</b>
        </p>
        <details v-else-if="excerpt.text" class="text-preview">
          <summary>{{ mode === 'rewrite' ? '选段' : selected }} · {{ excerpt.text.length }} 字符</summary>
          <p class="trial-text">{{ excerpt.text }}</p>
        </details>
        <p v-else class="trial-text caret">
          {{ excerpt.before.slice(-56) }}<b>│</b>{{ excerpt.after.slice(0, 56) }}
        </p>
        <template v-if="checking">
          <div v-if="!evidence.sources.length">
            <h3>证据不足</h3>
            <p class="muted">本段还没有能核实的事实或人物见闻。</p>
          </div>
          <small v-else-if="!evidence.issues.length">本机没有查到直接相反的记载。可点原句对照。</small>
        </template>
        <textarea
          v-if="!checking || quota"
          v-model="instruction"
          :disabled="sending"
          aria-label="助手要求"
          maxlength="500"
          rows="2"
          :placeholder="hint"
        />
        <div v-if="!checking || quota">
          <template v-for="side in ['before', 'after']" :key="side">
            <div class="trial-option" v-if="excerpt[side]">
              <details>
                <summary>{{ side === 'before' ? '上文' : '下文' }} · {{ excerpt[side].length }} 字符</summary>
                <p class="trial-text">{{ excerpt[side] }}</p>
              </details>
              <label v-if="side === 'before'"
                >附上<input type="checkbox" v-model="before" aria-label="附上上文" :disabled="sending"
              /></label>
              <label v-else
                >附上<input type="checkbox" v-model="after" aria-label="附上下文" :disabled="sending"
              /></label>
            </div>
          </template>
        </div>
        <div v-if="evidence.sources.length">
          <article class="trial-option" v-for="{ source, i, issue } in materials" :key="i">
            <div>
              <template v-if="issue">
                <h3>{{ issue.other ? '设定互相矛盾' : '明确矛盾' }}</h3>
                <p v-if="issue.other">{{ claimText(issue.other) }}</p>
                <p v-else-if="issue.quote !== excerpt.text.trim()">「{{ issue.quote }}」</p>
              </template>
              <p>{{ source.payload.text }}</p>
              <button class="source-line" type="button" :disabled="sending" @click="reveal(source)">
                <span>{{ source.passage.title }} · {{ source.passage.quote }}</span
                ><ArrowUpRight />
              </button>
            </div>
            <label
              ><input
                type="checkbox"
                :aria-label="'附上材料 ' + (i + 1)"
                v-model="marked"
                :value="i"
                :disabled="sending || (!marked.includes(i) && marked.length >= 6)"
            /></label>
          </article>
          <small class="muted" v-if="!preview"
            >{{ checking ? '勾选要复核的依据' : '可勾选随附设定' }}，最多六条。出处原文留在本机。</small
          >
        </div>
        <template v-if="!checking || (excerpt.text.trim() && evidence.sources.length)">
          <router-link v-if="preview" to="/settings#connection" class="link"
            >连接社区以使用模型<ChevronRight
          /></router-link>
          <button
            v-else-if="!quota"
            class="subtle"
            type="button"
            :disabled="preparing || (checking && !marked.length)"
            @click="prepare()"
          >
            <BookOpenCheck />{{ preparing ? '正在连接…' : checking ? '请模型复核' : '确认发送内容'
            }}<ChevronRight />
          </button>
          <button v-else-if="!online" type="button" class="link" @click="choosing = true">
            选择模型<ChevronDown />
          </button>
          <template v-else>
            <div>
              <button
                type="button"
                class="model-trigger"
                aria-label="选择模型"
                :disabled="sending"
                @click="choosing = true"
              >
                <span>{{ modelLabel(quota) }}</span
                ><ChevronDown />
              </button>
              <small>{{ requiresKey ? quota.provider + ' · ' : '' }}今日剩余 {{ quota.remaining }} 次</small>
              <small
                >将发送
                {{
                  excerpt.text.length +
                  (before ? excerpt.before.length : 0) +
                  (after ? excerpt.after.length : 0)
                }}
                字符正文{{
                  marked.length ? '、' + marked.length + ' 条材料' : ''
                }}和要求。设定私注留在本机。</small
              >
            </div>
            <input
              v-if="requiresKey && quota.remaining"
              v-model="secret"
              autocomplete="off"
              type="password"
              aria-label="本次密钥"
              placeholder="本次使用的 API 密钥"
              :disabled="sending"
            />
            <div class="trial-actions">
              <button v-if="sending" type="button" class="subtle" @click="stop">取消生成</button>
              <button v-else class="action" :disabled="!enabled">
                {{ !quota.remaining ? '今日额度已用完' : checking ? '发送核对' : '发送试写' }}
              </button>
            </div>
          </template>
        </template>
      </form>
    </template>
    <Discussion
      v-if="ready"
      v-show="mode === 'ask'"
      v-model:secret="secret"
      ref="discussion"
      :selection="selection"
      :chapter="chapter"
      :session="session"
      :incoming="incoming"
      :standalone="standalone"
      :apply="apply"
      @sketch="emit('sketch', $event)"
    >
      <template v-if="!standalone" #shortcuts>
        <template v-for="(label, key) in labels" :key="key">
          <button v-if="key !== 'ask'" :disabled="sending" @click="choose(key)">{{ label }}</button>
        </template>
      </template>
    </Discussion>
  </section>
</template>
<style scoped>
.writing-trial .stack {
  margin-top: 12px;
  gap: 10px;
}
.writing-trial form textarea {
  min-height: 64px;
  resize: vertical;
}
.trial-text {
  white-space: pre-wrap;
  line-height: 1.8;
  font-family: var(--font-body);
  margin: 6px 0 16px;
  text-spacing-trim: trim-start;
}
.trial-text.original,
.trial-text.caret {
  color: var(--text-secondary);
}
.trial-text.caret {
  margin: 0;
}
.trial-text b {
  color: var(--accent);
}
.trial-actions {
  display: flex;
  flex: none;
  gap: 12px;
  position: sticky;
  bottom: 0;
  background: var(--surface-workbench);
  padding-top: 8px;
}
.trial-actions button {
  flex: 1;
}
.trial-option {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  border-bottom: 1px solid var(--hairline-soft);
}
.trial-option > div,
.trial-option > details {
  min-width: 0;
  flex: 1;
}
.trial-option > div {
  padding-top: 10px;
}
.trial-option label,
.writing-trial summary {
  min-height: 44px;
  line-height: 44px;
  font-size: 14px;
}
.trial-option label {
  min-width: 44px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  color: var(--text-secondary);
}
.trial-option input {
  margin: 0;
}
</style>
