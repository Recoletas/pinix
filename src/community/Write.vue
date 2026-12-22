<script setup>
import { defineAsyncComponent, ref, watch, computed, nextTick } from 'vue'
import {
  BookOpenText,
  Plus,
  Settings2,
  ImagePlus,
  Layers,
  PenLine,
  Sparkles,
  ChevronRight,
  X,
} from 'lucide-vue-next'
import { useDraftPictures } from './useDraftPictures'
import { useVisualJobs } from './useVisualJobs'
import { useDraftReferences } from './useDraftReferences'
import { fingerprintDocument } from '../services/agents/authoring/authoringTextTransaction'
import { me, signedIn, api, notice, clearSession } from './state'
import { blankChapter, useDraft } from './useDraft'
import { kinds, authorship, roles, policyLabels } from '../../community/content.mjs'
import { hasPlate } from '@pinax/core/contracts/communityPublication'
import Sheet from './Sheet.vue'
import Trial from './Trial.vue'
import DraftMedia from './DraftMedia.vue'
import ArchiveEditor from './ArchiveEditor.vue'
import DraftOptions from './DraftOptions.vue'
import FandomPicker from './FandomPicker.vue'
import { isVisual } from '../../community/fandoms.mjs'

const PictureStudio = defineAsyncComponent(() => import('./PictureStudio.vue'))
const writing = useDraft()
const {
  input,
  content: draft,
  chapter,
  current,
  wrongAccount,
  ready,
  book,
  status,
  error,
  conflict,
  flush,
  copyDraft,
  busy,
  publish,
  excerpt,
  isOriginal,
  load,
  initialIntent,
} = writing
const studio = useVisualJobs(writing)
const readings = computed(() =>
  [...studio.variants, ...draft.value.alternatives].sort((a, b) => b.created - a.created),
)
const {
  origin,
  worlds,
  actor,
  context,
  errorContext,
  loadContext,
  isStory,
  permitted,
  timeline,
  cast,
  locations,
  selectWorld,
  toggle,
} = useDraftReferences(draft, ready, isOriginal)
const panel = ref(''),
  selection = ref(null)
const imported = ref(null),
  selected = ref([])
const headings = {
  publish: '确认发布',
  options: '作品信息',
  reference: '设定参考',
  archive: '公开档案',
  trial: '私人试读',
  alternatives: '私人试读稿',
  media: '插画与配图',
  draw: '试画',
  compare: '对照原文',
  results: '私人候选',
  chapters: '章节',
  import: '导入角色与世界书',
}
const heading = computed(() => headings[panel.value])
const {
  images,
  uploading,
  picturePositions,
  stalePicture,
  insertion,
  attachment,
  spotlight,
  openStudio,
  addCandidate,
  openMedia,
  media,
} = useDraftPictures(writing, panel, studio)
const canPublish = computed(
  () =>
    draft.value.title.trim() &&
    draft.value.chapters.every((c) => c.body.trim() || hasPlate(draft.value, c)) &&
    (!origin.value || context.value) &&
    !errorContext.value &&
    !uploading.value,
)
async function signedInAgain() {
  try {
    await api('/logout', {})
    await clearSession()
    signedIn()
  } catch (e) {
    notice(e.message)
  }
}
function startTrial() {
  if (!permitted.value.ai) {
    notice('该作品没有开放 AI 辅助')
    return
  }
  if (draft.value.mode === 'viewpoint' && !actor.value) {
    panel.value = 'reference'
    notice('先选择视角人物')
    return
  }
  const el = input.value,
    body = chapter.value.body
  let start = el.selectionStart,
    end = el.selectionEnd
  if (start === end) {
    start = body.slice(0, start).lastIndexOf('\n') + 1
    const line = body.indexOf('\n', end)
    end = line < 0 ? body.length : line
  }
  const text = body.slice(start, end)
  if (text.length > 3000) {
    notice('请选择 3,000 字以内的段落')
    return
  }
  selection.value = {
    chapter: chapter.value.id,
    anchor: text ? undefined : fingerprintDocument(body),
    text,
    start,
    end,
    before: body.slice(Math.max(0, start - 750), start),
    after: body.slice(end, end + 750),
  }
  panel.value = 'trial'
}
function remember(variation) {
  draft.value.alternatives.unshift(variation)
  void flush()
}
function dismiss(id) {
  if (studio.variants.some((v) => v.id === id)) return studio.dismiss(id)
  draft.value.alternatives = draft.value.alternatives.filter((a) => a.id !== id)
}
function adopt(variation) {
  const { id, start, end, mode, value, original } = variation
  const index = draft.value.chapters.findIndex((c) => c.id === variation.chapter)
  const body = draft.value.chapters[index]?.body
  if (
    body == null ||
    !permitted.value.ai ||
    end > body.length ||
    body.slice(start, end) !== original ||
    (!original && (variation.anchor ? variation.anchor !== fingerprintDocument(body) : body !== ''))
  ) {
    notice('原选段或授权有变化，请核对内容后重新试读。')
    return
  }
  current.value = index
  const left = mode === 'rewrite' ? start : end
  const replacement = mode === 'rewrite' ? value : (end && body[end - 1] !== '\n' ? '\n' : '') + value
  chapter.value.body = body.slice(0, left) + replacement + body.slice(end)
  const hasAuthorText = draft.value.chapters.some((c) => c !== chapter.value && c.body.trim()) || body.trim()
  if (draft.value.ai !== 'generated') draft.value.ai = hasAuthorText ? 'assisted' : 'generated'
  if (studio.variants.some((v) => v.id === id)) {
    void flush().then((ok) => {
      if (ok) void studio.dismiss(id)
    })
  } else dismiss(id)
  panel.value = ''
  nextTick(() => {
    input.value?.focus()
    input.value?.setSelectionRange(left, left + replacement.length)
  })
}
function addChapter() {
  draft.value.chapters.push(blankChapter())
  current.value = draft.value.chapters.length - 1
  panel.value = ''
}
function preview() {
  if (stalePicture.value) {
    notice('请重新选择插图所在的段落。')
    panel.value = 'media'
    return
  }
  if (['illustration', 'comic'].includes(draft.value.kind) && !draft.value.images.length) {
    panel.value = 'media'
    notice('请先添加作品图片。')
    return
  }
  if (!canPublish.value) {
    notice(errorContext.value || '请填写作品标题和正文。')
    return
  }
  if (isStory.value && draft.value.mode === 'viewpoint' && !actor.value) {
    panel.value = 'reference'
    notice('请选择视角人物')
    return
  }
  if (isStory.value && draft.value.mode === 'alternative' && !draft.value.diff.some((line) => line.trim())) {
    panel.value = 'reference'
    notice('请写下改变的前提')
    return
  }
  panel.value = 'publish'
}
const originArt = computed(() =>
  context.value?.references.find((p) => p.placement === origin.value?.placement),
)
let intentApplied = false
watch(
  [ready, () => context.value],
  ([isReady, ctx]) => {
    if (!isReady || intentApplied) return
    if (origin.value && !ctx) return
    intentApplied = true
    if (initialIntent.intent === 'upload') {
      openMedia()
      return
    }
    if (initialIntent.intent === 'draw') {
      openStudio('draw')
      return
    }
    if (!status.value && !draft.value.id && isStory.value && draft.value.mode !== 'free')
      panel.value = 'reference'
  },
  { immediate: true },
)
async function parse(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    const { readCommunityCard } = await import('../../shared/readCommunityCard')
    imported.value = await readCommunityCard(file)
    selected.value = imported.value.objects.map((o) => o.id)
    panel.value = 'import'
  } catch (e) {
    notice(e.message)
  }
}
function merge() {
  const value = imported.value
  draft.value.objects.push(
    ...value.objects
      .filter((o) => selected.value.includes(o.id))
      .map((o) => ({ ...o, id: crypto.randomUUID(), related: [], reveals: [] })),
  )
  if (!draft.value.title) draft.value.title = value.title
  if (!chapter.value.body) chapter.value.body = value.opening
  if (value.author) draft.value.credit = [draft.value.credit, value.author].filter(Boolean).join('、')
  imported.value = null
  panel.value = 'archive'
}
</script>
<template>
  <section v-if="!me" class="empty"><button class="action" @click="signedIn">登录后创作</button></section>
  <section v-else-if="wrongAccount" class="empty">
    请用原账号继续编辑这份草稿。<button class="subtle" @click="signedInAgain">切换账号</button>
  </section>
  <div v-else-if="error" class="empty">{{ error }}<button class="subtle" @click="load">重新打开</button></div>
  <main v-else-if="ready" class="manuscript">
    <section class="row section toolbar">
      <button @click="panel = 'options'" class="quiet title">
        <Settings2 /><span
          >{{ book?.title || draft.fandoms?.join(' × ') || '原创'
          }}{{ !isOriginal || isVisual(draft.kind) ? ' · ' + kinds[draft.kind] : '' }}</span
        >
      </button>
      <span class="spacer"></span>
      <button class="quiet" v-if="conflict" @click="copyDraft">另存一份</button>
      <button v-else-if="status" class="quiet" @click="flush">{{ status }}</button>
      <button :disabled="busy" class="action" @click="preview">发布</button>
    </section>
    <section class="section writing">
      <div v-if="draft.writingPrompt" class="row writing-prompt">
        <p class="muted spacer">{{ draft.writingPrompt }}</p>
        <button aria-label="移除写作题" @click="delete draft.writingPrompt"><X /></button>
      </div>
      <button v-if="draft.from?.quote || draft.from?.placement" class="origin" @click="panel = 'reference'">
        <span
          >{{ draft.from.placement ? '来自插画' : ''
          }}{{ draft.from.placement && draft.from.quote ? ' · ' : '' }}{{ draft.from.quote }}</span
        ><ChevronRight />
      </button>
      <button v-if="studio.pending.length || studio.busy" class="quiet" @click="openStudio('results')">
        {{ studio.busy ? '生成中…' : '私人候选 · ' + studio.pending.length }} <ChevronRight />
      </button>
      <button v-if="readings.length" class="quiet" @click="panel = 'alternatives'">
        私人试读稿 · {{ readings.length }} <ChevronRight />
      </button>
      <div v-if="errorContext" class="row" role="alert">
        {{ errorContext }}<button @click="loadContext">重试</button>
      </div>
      <input
        class="book-title"
        aria-label="作品标题"
        v-model="draft.title"
        maxlength="160"
        placeholder="标题"
        autocomplete="off"
      />
      <input
        v-if="draft.chapters.length > 1 || isOriginal"
        class="chapter-title"
        v-model="chapter.title"
        placeholder="章名（可选）"
        maxlength="250"
      />
      <div class="ribbon" v-if="draft.images.length">
        <img
          v-for="m in draft.images"
          :key="m.placement"
          :src="images[m.id]"
          alt="已附图片"
          @click="
            () => {
              spotlight = m.id
              panel = 'media'
            }
          "
        />
      </div>
      <textarea
        ref="input"
        class="body"
        v-model="chapter.body"
        aria-label="正文"
        :placeholder="['illustration', 'comic'].includes(draft.kind) ? '画注（可选）' : '正文'"
        maxlength="500000"
      ></textarea>
    </section>
    <footer class="tools">
      <button @click="panel = 'chapters'" aria-label="章节"><BookOpenText /></button>
      <button @pointerdown.prevent @click="openMedia" aria-label="配图"><ImagePlus /></button>
      <button @click="panel = isOriginal ? 'archive' : 'reference'">
        <Layers />{{ isOriginal ? '档案' : '参考' }}
      </button>
      <button v-if="permitted.ai" @pointerdown.prevent @click="startTrial"><Sparkles />试读</button>
      <small>{{ chapter.body.trim().length }} 字</small>
    </footer>
    <Sheet :show="!!panel" :title="heading" @close="!busy && (panel = '')">
      <section v-if="panel === 'chapters'" class="stack">
        <button
          v-for="(ch, i) in draft.chapters"
          :key="ch.id"
          class="row"
          :aria-pressed="i === current"
          @click="
            () => {
              current = i
              panel = ''
            }
          "
        >
          {{ i + 1 }}&emsp;{{ ch.title || draft.title || '无标题' }}<PenLine />
        </button>
        <button class="subtle" @click="addChapter"><Plus />新章节</button>
      </section>
      <DraftOptions
        v-else-if="panel === 'options'"
        v-model="draft"
        v-bind="{ context, book, worlds, isOriginal, isStory, permitted }"
        @select="selectWorld"
        @import="parse"
        @close="panel = ''"
      />
      <section v-else-if="panel === 'reference'" class="stack">
        <p v-if="origin?.placement">起笔插画{{ originArt?.caption ? ' · ' + originArt.caption : '' }}</p>
        <p v-if="origin?.quote" class="excerpt">{{ origin.quote }}</p>
        <small v-if="context">取自 {{ context.author }}《{{ context.title }}》</small>
        <label v-if="timeline.length && !draft.from?.chapter"
          >参考到
          <select
            v-model="draft.at"
            @change="
              () => {
                draft.characters = []
                draft.related = []
              }
            "
          >
            <option value="">已读部分</option>
            <option v-for="c in timeline" :key="c.id" :value="c.id">{{ c.title }}</option>
          </select>
        </label>
        <label v-if="draft.mode === 'alternative'"
          >改变的前提<textarea
            :value="draft.diff.join('\n')"
            @input="draft.diff = $event.target.value.split('\n')"
            placeholder="如果那封信根本没寄出去……"
          ></textarea>
        </label>
        <div v-if="draft.mode === 'viewpoint' && context && !cast.length">
          <small>起笔处还没有公开的人物可选。</small>
          <button class="link" @click="draft.mode = 'free'">改为自己写</button>
        </div>
        <label v-else-if="draft.mode === 'viewpoint'"
          >视角人物<select
            :value="actor"
            @change="draft.characters = $event.target.value ? [$event.target.value] : []"
          >
            <option value="">选择人物</option>
            <option v-for="p in cast" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select></label
        >
        <div v-else-if="cast.length" class="choices">
          <button
            class="subtle"
            v-for="p in cast"
            :key="p.id"
            :aria-pressed="draft.characters.includes(p.id)"
            @click="toggle(p.id, true)"
          >
            {{ p.name }}
          </button>
        </div>
        <div v-if="!actor" class="choices">
          <button
            v-for="p in locations"
            :key="p.id"
            :aria-pressed="draft.related.includes(p.id)"
            @click="toggle(p.id, false)"
          >
            {{ p.name }}
          </button>
        </div>
        <p v-if="errorContext" role="alert">{{ errorContext }}</p>
        <template v-if="context">
          <div v-for="o in context.objects" :key="o.id">
            <strong>{{ o.name }}</strong>
            <p>{{ o.text }}</p>
          </div>
          <h3 v-if="context.facts.length">{{ actor ? '此时已知' : '已公开的事实' }}</h3>
          <p v-for="f in context.facts" :key="f.id">{{ f.text }}</p>
          <small v-if="!context.objects.length">这里还没有可见的档案。</small>
        </template>
        <button class="subtle" @click="panel = ''">回到正文</button>
      </section>
      <ArchiveEditor v-else-if="panel === 'archive'" :draft="draft" :map-src="images[draft.map]" />
      <Trial
        v-else-if="panel === 'trial'"
        :draft="draft"
        :context="context"
        :studio="studio"
        :images="images"
        :count="readings.length"
        :selection="selection"
        @generated="remember"
        @adopt="adopt"
      />
      <section v-else-if="panel === 'alternatives'" class="stack">
        <article v-for="variant in readings" :key="variant.id" class="stack">
          <small
            >{{ variant.mode === 'rewrite' ? '改写' : '续写' }} ·
            {{ new Date(variant.created).toLocaleString() }}</small
          >
          <p v-if="variant.original" class="quiet">{{ variant.original }}</p>
          <p class="variant">{{ variant.value }}</p>
          <div class="row">
            <button
              class="quiet"
              @click="
                () => {
                  dismiss(variant.id)
                  if (!readings.length) panel = ''
                }
              "
            >
              删除
            </button>
            <button class="subtle" :disabled="!permitted.ai" @click="adopt(variant)">采用到草稿</button>
          </div>
        </article>
      </section>
      <section class="stack" v-else-if="panel === 'import' && imported">
        <h3>{{ imported.title }}</h3>
        <small>{{ imported.author }}</small>
        <label v-for="o in imported.objects" :key="o.id"
          ><input type="checkbox" v-model="selected" :value="o.id" /> {{ o.name }} · {{ roles[o.kind] }}
          <p class="excerpt">{{ o.text }}</p></label
        >
        <button class="action" :disabled="!selected.length" @click="merge">
          导入 {{ selected.length }} 项到草稿
        </button>
      </section>
      <PictureStudio
        :key="panel"
        v-else-if="['compare', 'draw', 'results'].includes(panel)"
        :kind="panel"
        :draft="draft"
        :studio="studio"
        :images="images"
        :context="context"
        :picture-positions="picturePositions"
        :chapter="chapter"
        :insertion="insertion"
        :attachment="attachment"
        :adopt="addCandidate"
        :initial-reference-placement="initialIntent.referencePlacement || draft.from?.placement"
        :initial-scene-prompt="initialIntent.scenePrompt"
        @back="panel = 'media'"
        @results="panel = 'results'"
        @again="openStudio"
      />
      <DraftMedia
        v-else-if="panel === 'media'"
        v-model:draft="draft"
        :images="images"
        :spotlight="spotlight"
        :uploading="uploading"
        :studio="studio"
        :allowed="permitted.ai && permitted.fork"
        @studio="openStudio"
        :picture-positions="picturePositions"
        :objects="isOriginal ? draft.objects : [...cast, ...locations]"
        :chapter="chapter"
        :insertion="insertion"
        @upload="media"
        @close="panel = ''"
      />
      <section v-else-if="panel === 'publish'" class="stack">
        <h2>{{ draft.title }}</h2>
        <FandomPicker
          v-model="draft.fandoms"
          :inherited="context?.fandoms || book?.fandoms"
          :required="isVisual(draft.kind) && !draft.world"
        />
        <small v-if="draft.fandoms?.length"
          >将标注为同人作品。请保留来源署名，仅发布和授权自己的创作部分。</small
        >
        <small v-if="studio.pending.length || studio.busy">发布后会清除未采用的候选和正在进行的试画。</small>
        <small v-if="readings.length"
          >发布后将清理这份草稿和 {{ readings.length }} 份私人试读稿。未采用的文字不会公开。</small
        >
        <small
          >{{ draft.chapters.length }} 章 · {{ draft.images.length }} 张配图{{ draft.id ? ' · 修订版' : '' }}
          {{ isOriginal ? '· ' + draft.objects.length + ' 份档案' : '' }}</small
        >
        <button v-if="draft.images.length" class="link" @click="panel = 'media'">核对配图与位置 ›</button>
        <label
          >发现页摘录<textarea v-model="draft.excerpt" :placeholder="excerpt" maxlength="600"></textarea>
        </label>
        <div class="row">
          <select v-model="draft.ai" class="spacer" aria-label="创作方式">
            <option
              v-for="(t, k) in authorship"
              :key="k"
              :value="k"
              :disabled="!permitted.ai && k !== 'human'"
            >
              {{ t }}
            </option>
          </select>
          <label>完结 <input type="checkbox" v-model="draft.complete" /></label>
        </div>
        <label
          v-for="(name, k) in policyLabels"
          v-show="(isOriginal || k !== 'tavern') && permitted[k]"
          :key="k"
          class="row"
          >{{ name }}<input v-model="draft.policy[k]" type="checkbox"
        /></label>
        <label v-if="isStory && draft.diff.length && context?.adoptable" class="row"
          >授权原作者把「变化的前提」收入正式设定<input type="checkbox" v-model="draft.allowAdoption"
        /></label>
        <small v-if="draft.from">{{ context?.author }}《{{ context?.title }}》将显示在来源署名中。</small>
        <button class="action" :disabled="busy" @click="publish">{{ busy ? '发布中…' : '确认发布' }}</button>
      </section>
    </Sheet>
  </main>
</template>
<style scoped>
.writing-prompt {
  align-items: flex-start;
  padding: 12px 0;
  font-size: 14px;
  line-height: 1.75;
  gap: 8px;
}
.writing-prompt button {
  flex: none;
  padding: 6px;
}

.toolbar .title span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.toolbar .title {
  min-width: 0;
  flex-shrink: 1;
  max-width: 50%;
}

.variant {
  white-space: pre-wrap;
  line-height: 1.9;
}
.manuscript {
  min-height: calc(100dvh - var(--bar-height) - env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
}
.section.toolbar {
  position: sticky;
  top: var(--bar-height);
  z-index: 5;
  background: var(--surface-workbench);
  border-block: 1px solid var(--hairline-soft);
  padding-block: 6px;
}
.title {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
  font-size: 14px;
  text-align: left;
}
.title svg {
  margin-right: 6px;
  width: 16px;
}
.toolbar button:not(.title) {
  flex: none;
}
.writing {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.writing input,
.writing textarea.body {
  padding: 6px 0;
  background: none;
  border: 0;
  border-radius: 0;
  color: var(--text-primary);
}
.writing .book-title {
  font: 650 24px/1.6 var(--font-display);
}
.writing .chapter-title {
  font: 550 18px/1.6 var(--font-display);
}
.writing textarea.body {
  font: 18px/1.9 var(--font-body);
  text-spacing-trim: space-all;
  text-autospace: no-autospace;
  line-break: strict;
  flex: 1;
  resize: none;
  min-height: 36dvh;
  field-sizing: content;
}
.origin {
  justify-content: flex-start;
  width: 100%;
  font-size: 13px;
  color: var(--text-secondary);
  text-align: left;
}
.origin span {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.tools {
  display: flex;
  z-index: 4;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  border-top: 1px solid var(--hairline-soft);
  padding: 4px var(--gutter) env(safe-area-inset-bottom);
  font-size: 14px;
  background: var(--surface-workbench);
  position: sticky;
  bottom: 0;
}
.tools small {
  margin-left: auto;
}
.tools button {
  gap: 4px;
  min-width: 32px;
}
.ribbon,
.choices {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.ribbon img {
  width: 60px;
  height: 60px;
  border-radius: 6px;
}
.choices [aria-pressed='true'] {
  background: var(--accent-light);
}
</style>
