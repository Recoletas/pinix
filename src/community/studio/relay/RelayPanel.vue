<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { changeExcerpt, resolvedText } from '../../../../shared/relayText.js'
import RelayPictures from './RelayPictures.vue'

const props = defineProps({
  session: { type: Object, required: true },
  phone: Boolean,
  bookId: String,
  account: String,
})
const emit = defineEmits(['busy', 'changed', 'open'])
const index = shallowRef(null),
  active = shallowRef(null),
  mode = ref(''),
  plan = ref(null)
const busy = ref(false),
  message = ref(''),
  problem = ref(''),
  offline = shallowRef([]),
  repair = shallowRef(null)
const device = props.phone ? '电脑' : '手机'
const charge = (n) => (n > 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MiB' : Math.ceil(n / 1024) + ' KiB')
const date = (value) => new Date(value).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
const rows = computed(() => plan.value?.rows || [])
const selected = computed(() => rows.value.filter((row) => row.selected))
const photoCount = computed(() =>
  mode.value === 'send'
    ? selected.value.reduce((n, r) => n + r.options.filter((o) => o.selected).length, 0)
    : rows.value.reduce((n, r) => n + (r.payload.pictures?.length || 0), 0),
)
const ready = computed(() =>
  mode.value === 'send'
    ? selected.value.length
    : rows.value.every(
        (row) =>
          (row.written || row.compare.choices.every((c) => c.choice)) &&
          (!row.reviewPosition || row.confirmed) &&
          (!row.asNew || row.title.trim()),
      ),
)
const titleOf = (entry) => entry.name || (entry.last ? '来自电脑 · ' + date(entry.last.sentAt) : '私稿')
const reviewed = computed(() =>
  mode.value === 'receive'
    ? rows.value.map((row) => {
        const resolved = resolvedText(row.compare, row.payload)
        return resolved ? changeExcerpt(row.current?.payload, resolved) : null
      })
    : [],
)
const local = computed(() => offline.value.filter((row) => !props.bookId || row.bookId === props.bookId))
const activeBook = (entry) => entry.link.bookId === props.bookId
function back() {
  mode.value = ''
  active.value = null
  plan.value = null
  message.value = ''
  repair.value = null
}
async function load() {
  back()
  index.value = null
  const data = await props.session.refresh()
  if (props.bookId) data.entries.sort((a, b) => Number(activeBook(b)) - Number(activeBook(a)))
  index.value = data
  if (data.closed) message.value = '接力已关闭，云端已清除。'
  else if (data.removed) message.value = '另一台设备已关闭接力，本机原稿已保留。'
}
const progress = ref('')
function report(text) {
  progress.value = text
}
async function run(job, write = false) {
  if (busy.value) return
  busy.value = true
  progress.value = ''
  emit('busy', true)
  problem.value = ''
  message.value = ''
  try {
    await job()
  } catch (error) {
    if (write) {
      back()
      index.value = null
    }
    if (error.reconnect) repair.value = error.reconnect
    problem.value = error.message
    if (!index.value) offline.value = await props.session.local()
  } finally {
    busy.value = false
    emit('busy', false)
  }
}
function refresh() {
  return run(load)
}
onMounted(refresh)
const online = () => {
  if (!index.value) void refresh()
}
function resume() {
  if (!mode.value && !repair.value && !document.hidden && navigator.onLine) void refresh()
}
onMounted(() => document.addEventListener('visibilitychange', resume))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', resume))
onMounted(() => window.addEventListener('online', online))
onBeforeUnmount(() => window.removeEventListener('online', online))
function inspect(entry) {
  run(async () => {
    const batch = await props.session.inspect(entry)
    active.value = entry
    plan.value = batch
    mode.value = 'receive'
  })
}
function prepare(entry) {
  run(async () => {
    const send = await props.session.outgoing(entry.link)
    if (!send.length) {
      message.value = '两端已对齐，没有需要发送的改动。'
      return
    }
    active.value = entry
    plan.value = { rows: send }
    mode.value = 'send'
  })
}
function toggle(row) {
  row.selected = !row.selected
  if (!row.selected) for (const o of row.options) o.selected = false
  if (row.request.base) return
  const index = rows.value.indexOf(row)
  // New chapters are a continuous prefix, revisions are individually selectable.
  rows.value.forEach((r, i) => {
    if (!r.request.base && (row.selected ? i < index : i > index)) {
      r.selected = row.selected
      if (!r.selected) for (const o of r.options) o.selected = false
    }
  })
}
function choose(row, option) {
  option.selected = !option.selected
  if (option.selected && !row.selected) toggle(row)
  if (row.mediaOnly) row.selected = row.options.some((p) => p.selected)
}
function submit() {
  const incoming = mode.value === 'receive'
  const withPictures = photoCount.value
  const link = active.value.link
  run(async () => {
    if (incoming) {
      await props.session.receive(link, plan.value, report)
    } else await props.session.send(link, rows.value, report)
    await load()
    if (incoming) message.value = withPictures ? '已接收，正文与原图已保存。' : '已接收，正文已保存。'
  }, true)
}
function askClose(entry) {
  active.value = entry
  mode.value = 'close'
}
function close() {
  run(async () => {
    await props.session.close(active.value.link)
    await load()
    message.value = '已关闭，云端已清除。'
  }, true)
}
function reconnect(item) {
  run(async () => {
    await props.session.reconnect(repair.value, item)
    emit('changed')
    await load()
    message.value = '已重连，请重新核对正文。'
  }, true)
}
function retry(entry) {
  run(async () => {
    await props.session.retry(entry.link, entry.retry, report)
    await load()
  }, true)
}
defineExpose({ back, hasDetail: () => !!mode.value })
</script>

<template>
  <div class="relay" :class="{ 'relay-desktop': !phone }" :aria-busy="busy">
    <div v-if="!phone || !mode" class="relay-top">
      <button v-if="mode" :disabled="busy" @click="back"><InkIcon name="caret-left" />返回</button>
      <span v-else>{{ phone ? account : '我的接力' }}</span>
      <button v-if="!mode" :disabled="busy" aria-label="刷新接力" @click="refresh"><InkIcon name="arrows-clockwise" /></button>
    </div>
    <p v-if="busy" role="status">{{ progress || '正在核对…' }}</p>
    <p v-else-if="problem" role="alert">{{ problem }}</p>
    <p v-if="message" class="success" role="status"><InkIcon name="check" />{{ message }}</p>
    <fieldset :disabled="busy">
      <template v-if="repair">
        <h3>重连原文件</h3>
        <p>{{ repair.path }} 已移走。请选择同一目录内的新文件，确认后保留原章节编号。</p>
        <button class="relink" v-for="item in repair.candidates" :key="item.path" @click="reconnect(item)">
          <strong>{{ item.path }}</strong
          ><small>{{ item.match ? '内容一致' : '内容有差异' }} · {{ item.sample }}</small>
        </button>
        <p v-if="!repair.candidates.length">同一目录下没有未绑定的文本，请先放回原稿。</p>
      </template>
      <template v-else-if="mode === 'close'">
        <h3>关闭《{{ titleOf(active) }}》接力？</h3>
        <p>
          清除这本书在服务器上的待收章节、暂存原图和回执。两台设备上的原稿和图片都保留。离线时先停发，联网后清除。
        </p>
        <div class="relay-actions">
          <button @click="back">取消</button><button class="danger" @click="close">关闭并清除</button>
        </div>
      </template>
      <template v-else-if="mode === 'send'">
        <h3>{{ active.link.name }}</h3>
        <p>发到{{ device }} · {{ account }}</p>
        <template v-for="row in rows" :key="row.local">
          <label class="relay-select">
            <input type="checkbox" :checked="row.selected" :disabled="row.mediaOnly" @change="toggle(row)" />
            <span
              >{{ row.request.payload.title
              }}<small
                >{{
                  row.mediaOnly
                    ? '正文未改，可附图'
                    : row.resend
                      ? '重发给新设备'
                      : row.request.open
                        ? '首次接力'
                        : row.request.base
                          ? '修订'
                          : '续章'
                }}
                · {{ row.request.payload.body.length.toLocaleString() }} 字符</small
              ></span
            >
          </label>
          <RelayPictures
            v-if="row.options.length"
            :row="row"
            :load="(id) => session.preview(active.link.bookId, row.local, id)"
            @choose="choose(row, $event)"
          />
        </template>
        <p v-if="rows.every((r) => r.resend) && !phone">换手机或重装后，可以重发末章。</p>
        <small class="relay-privacy">
          发送书名、章名、正文和段落标识。{{
            photoCount ? '另附勾选的原图，原件可能含拍摄地点。' : '图片需单独勾选。'
          }}私注和设定留在本机。待收稿保留 30 天，收齐后清除。
        </small>
      </template>
      <template v-else-if="mode === 'receive'">
        <h3>{{ rows[0].payload.bookTitle }}</h3>
        <p>来自{{ device }} · {{ rows.length }} 章</p>
        <article v-for="(row, index) in rows" :key="row.event.id" class="relay-chapter">
          <h4>
            {{
              row.written
                ? '核对已写章节'
                : row.asNew
                  ? '新增'
                  : row.payload.pictures && !reviewed[index]?.length && !row.compare.choices.length
                    ? '配图'
                    : '修订'
            }}
            · {{ row.payload.title }}
          </h4>
          <small v-if="row.written">{{
            row.payload.pictures ? '正文已保存，继续核对原图和位置。' : '本机已保存，再次确认只补发回执。'
          }}</small>
          <template v-else>
            <template v-if="row.asNew">
              <blockquote>
                {{ row.payload.body.slice(0, 200) }}<span v-if="row.payload.body.length > 200">…</span>
              </blockquote>
              <details :open="row.reviewPosition">
                <summary>接收后的章名</summary>
                <input type="text" v-model="row.title" aria-label="接收后的章名" maxlength="120" />
              </details>
              <label v-if="row.reviewPosition" class="relay-select">
                <input type="checkbox" v-model="row.confirmed" />
                <span
                  >{{
                    row.separate
                      ? '这台设备没有共同版本，另存一份'
                      : '原接在「' + (row.expected || '已移除的章节') + '」之后'
                  }}<small>{{
                    row.tail ? '确认追加到本机「' + row.tail + '」之后' : '确认在本机另建作品'
                  }}</small></span
                >
              </label>
            </template>
            <template v-else>
              <div v-for="(part, i) in row.compare.choices" class="relay-choice" :key="i">
                <strong>{{ part.field === 'title' ? '两边都改了章名' : '两边都改了这一处' }}</strong>
                <details v-if="part.base !== undefined">
                  <summary>上次共同版本</summary>
                  <p>{{ part.base || '空段' }}</p>
                </details>
                <div class="compare">
                  <label v-for="pick in ['here', 'there']" :key="pick" class="relay-select">
                    <input type="radio" v-model="part.choice" :value="pick" />
                    <span
                      ><small>{{ pick === 'here' ? '本机' : device }}</small
                      >{{ part[pick] || '删除此段' }}</span
                    >
                  </label>
                </div>
                <label v-if="part.field === 'body' && part.here && part.there" class="relay-select"
                  ><input type="radio" value="both" v-model="part.choice" />两段都留</label
                >
              </div>
              <details v-if="reviewed[index]?.length" :open="!row.compare.choices.length">
                <summary>接收后的改动</summary>
                <div class="relay-diff">
                  <div
                    v-for="(line, i) in reviewed[index]"
                    :key="i"
                    :class="line.added ? 'addition' : 'deletion'"
                  >
                    {{ line.value }}
                  </div>
                </div>
              </details>
              <small v-else-if="reviewed[index]">本机正文和章名保持不变。</small>
            </template>
          </template>
          <RelayPictures
            v-if="row.payload.pictures"
            :row="row"
            :load="(hash) => session.thumbnail(active.link, row.event, hash)"
            @references="row.references = $event"
          />
        </article>
      </template>
      <template v-else-if="index">
        <template v-if="!index.entries.length">
          <h3>把正在写的那一章带走</h3>
          <p>在电脑上打开原稿，点目录上方的「＋」，选「手机接力」。用同一账号发送末章后，在这里接收。</p>
        </template>
        <article v-for="entry in index.entries" :key="entry.link.id" class="relay-entry">
          <h3>{{ titleOf(entry) }}</h3>
          <p v-if="entry.missing">本机找不到这本书，恢复原稿后可继续接力。</p>
          <p v-else-if="entry.incoming.length">{{ entry.incoming.length }} 章待接收</p>
          <p v-else-if="entry.retry.length">上次发送中断，重试将发送当时选定的版本。</p>
          <p v-else-if="entry.pending.length" role="status">
            已发送 {{ entry.pending.length }} 章，等待{{ device }}接收。
          </p>
          <p v-else-if="entry.unavailable">当前没有待收章节。需要重连时请在电脑重新发送。</p>
          <p v-else-if="entry.last?.status === 'received'">
            {{ date(entry.last.sentAt) }} · {{ entry.link.chapters.length }} 章已关联
          </p>
          <p v-else-if="!entry.last">从这本书的末章开始。随时可以在手机上改写或另开下一章。</p>
          <small v-if="entry.expired.length"
            >有 {{ entry.expired.length }} 章已过期，需在发送端重新选择。</small
          >
          <small
            v-if="entry.pending.length && Date.parse(entry.pending[0].expiresAt) - Date.now() <= 604800000"
            class="danger"
            >{{ date(entry.pending[0].expiresAt) }} 起有稿件过期，请及时接收。</small
          >
          <div class="relay-actions">
            <button v-if="entry.incoming.length && !entry.missing" class="go" @click="inspect(entry)">
              <InkIcon name="download-simple" />查看来稿
            </button>
            <button v-else-if="entry.retry.length && !entry.missing" class="go" @click="retry(entry)">
              重试发送
            </button>
            <button v-else-if="entry.canSend" class="go" @click="prepare(entry)">
              <InkIcon name="upload-simple" />{{ entry.last ? '查看可发送章节' : '选择末章' }}
            </button>
            <button
              v-if="phone && !entry.unknown && !entry.missing && entry.link.chapters.length"
              @click="emit('open', entry.link)"
            >
              继续写<InkIcon name="arrow-right" />
            </button>
            <button v-if="entry.link.rev || entry.last" class="quiet" @click="askClose(entry)">
              关闭接力
            </button>
          </div>
        </article>
        <small class="usage">待收 {{ charge(index.used) }} / {{ charge(index.limit) }} · 仅本人可见</small>
      </template>
      <template v-else-if="!busy">
        <div v-for="link in local" :key="link.id" class="relay-entry">
          <strong>{{ link.name }}</strong>
          <small v-if="link.closing">已停发 · 待联网清除</small>
          <button v-else @click="askClose({ link, name: link.name })">关闭接力</button>
        </div>
        <button class="go" @click="refresh">重新核对</button>
      </template>
    </fieldset>
    <div class="relay-bottom" v-if="mode === 'send' || mode === 'receive'">
      <button class="go" :disabled="busy || !ready" @click="submit">
        {{ mode === 'send' ? '发送 ' + selected.length + ' 章' : '确认接收 ' + rows.length + ' 章' }}
        <template v-if="photoCount"> · {{ photoCount }} 张图</template>
      </button>
    </div>
  </div>
</template>
<style scoped>
.relay {
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  --rule: var(--hairline-soft, var(--border));
}
.relay fieldset {
  border: 0;
  padding: 0;
  min-width: 0;
  margin: 0;
}
.relay h3 {
  font-size: 19px;
  font-weight: 620;
  line-height: 1.45;
  margin: 12px 0 4px;
}
.relay h4 {
  font-size: 16px;
  margin: 0 0 6px;
}
.relay small,
.relay-top,
.relay p {
  color: var(--text-secondary);
}
.relay small {
  display: block;
  font-size: 13px;
}
.relay p {
  margin: 6px 0 16px;
}
.relay p[role='alert'],
.relay .danger {
  color: var(--danger);
}
.relay .success {
  color: var(--accent);
  display: flex;
  gap: 6px;
  align-items: center;
}
.relay-top,
.relay-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.relay-top {
  justify-content: space-between;
  font-size: 13px;
  min-height: 44px;
}
.relay-actions {
  margin-top: 12px;
}
.relay-actions .quiet {
  color: var(--text-secondary);
  margin-left: auto;
}
.relay button {
  font-size: 14px;
  padding: 0 8px;
  min-height: var(--relay-touch, 34px);
}
.relay button.go {
  padding-inline: 16px;
  color: var(--workbench-action-text);
  background: var(--workbench-action);
  border-radius: var(--control-radius);
  font-weight: 500;
}
.relay button.go:hover {
  background: var(--workbench-action-hover, var(--workbench-action));
}
.relay button:disabled {
  opacity: 0.55;
  cursor: default;
}
.relay svg {
  width: 17px;
  height: 17px;
}
.relay-entry,
.relay-chapter,
.relay-select,
.relink {
  border-bottom: 1px solid var(--rule);
  padding: 15px 0;
}
.relay-select,
.relink {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 44px;
  cursor: pointer;
}
.relay .relink {
  flex-direction: column;
  align-items: start;
  gap: 2px;
  min-height: 65px;
  text-align: left;
}
.relay-select span {
  white-space: pre-wrap;
}
.relay .relay-select input {
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--accent);
  flex-shrink: 0;
  padding: 0;
}
.relay summary {
  padding: 8px 0;
  cursor: pointer;
  color: var(--text-secondary);
}
.relay-diff,
.relay blockquote {
  margin: 6px 0 14px;
  font: 16px/1.85 var(--font-body, var(--font-interface));
  white-space: pre-wrap;
  max-height: 35vh;
  overflow: auto;
}
.relay-diff > div {
  padding: 4px 10px;
}
.relay-diff .addition {
  background: color-mix(in srgb, var(--success, #369c75) 12%, transparent);
  border-inline-start: 2px solid var(--success, #369c75);
}
.relay-diff .deletion {
  background: color-mix(in srgb, var(--danger) 9%, transparent);
  text-decoration: line-through;
  border-inline-start: 2px solid var(--danger);
}
.relay-choice {
  margin: 10px 0;
}
.relay-choice .relay-select {
  padding: 10px 0;
}
.relay-desktop .compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.relay-desktop .relay-choice .relay-select {
  padding: 8px;
  gap: 8px;
  border: 0;
  box-sizing: border-box;
  align-items: flex-start;
  cursor: pointer;
}
.relay-desktop .relay-choice input {
  margin-top: 3px;
}
.relay-desktop .compare label {
  background: var(--surface-workbench-muted);
  border-radius: var(--control-radius);
}
.relay-desktop .compare label:has(:checked) {
  background: var(--accent-light);
}
.relay-desktop .relay-chapter {
  padding: 10px 0;
}
.relay-desktop h3 {
  margin: 4px 0;
}
.relay-desktop p {
  margin: 4px 0 8px;
}
.relay-desktop summary {
  padding: 4px 0;
}
.relay-bottom {
  display: flex;
  justify-content: flex-end;
  border-top: 1px solid var(--rule);
  padding: 12px 0;
}
.relay:has(.relay-bottom) {
  display: flex;
  flex-direction: column;
}
.relay:has(.relay-bottom) fieldset {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.relay-desktop:has(.relay-bottom) {
  flex: 1;
  min-height: 0;
}
.relay .relay-privacy {
  margin: 16px 0 24px;
  line-height: 1.75;
}
.relay:not(.relay-desktop) .relay-select {
  font-size: 16px;
}
.usage {
  margin-top: 18px;
}
</style>
