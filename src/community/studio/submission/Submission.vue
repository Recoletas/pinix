<script setup>
import { useSubmissionText } from './useSubmissionText'
import HistoryButtons from '../editor/HistoryButtons.vue'
import PunctuationBar from '../editor/PunctuationBar.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { defineAsyncComponent, ref, computed } from 'vue'
import DraftSources from './DraftSources.vue'
import { useSubmissionForms } from './useSubmissionForms'
import { useSubmission } from './useSubmission'
import { kinds, authorship, roles, policyLabels } from '../../../../community/content.mjs'
import Sheet from '../../shell/ui/Sheet.vue'
import Trial from '../assistant/Trial.vue'
import DraftMedia from './DraftMedia.vue'
import ArchiveEditor from './ArchiveEditor.vue'
import DraftOptions from './DraftOptions.vue'
import PublicationOptions from './PublicationOptions.vue'
import { isVisual } from '../../../../community/fandoms.mjs'

const PictureStudio = defineAsyncComponent(() => import('../art/PictureStudio.vue'))
const writing = useSubmission()
const {
  me, signedIn, signedInAgain,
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
const panel = ref('')
const { studio, references, pictures, preview } = useSubmissionForms(writing, panel)
const { worlds, actor, context, errorContext, loadContext, isStory, permitted, cast, locations, selectWorld } = references
const {
  focused, typing, composing, canUndo, canRedo, historyCommand, historyKey, beforeEdit, edit,
  compositionStart, compositionEnd, insertMark, readings, selection, startTrial, dismiss, adopt, remember,
  addChapter, parse, merge, imported, selected,
} = useSubmissionText(writing, studio, panel, actor, permitted)
const trialPanel = ref()
const headings = {
  publish: '确认发布',
  options: '作品信息',
  reference: '设定参考',
  archive: '公开档案',
  trial: '助手',
  alternatives: '私人试读稿',
  media: '插画与配图',
  draw: '试画',
  compare: '对照原文',
  results: '私人候选',
  chapters: '章节',
  import: '导入角色与世界书',
}
const heading = computed(() => trialPanel.value?.title || headings[panel.value])
const {
  images,
  uploading,
  picturePositions,
  insertion,
  attachment,
  spotlight,
  openStudio,
  addCandidate,
  openMedia,
  media,
} = pictures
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
        <InkIcon name="sliders-horizontal" /><span
          >{{ book?.title || draft.fandoms?.join(' × ') || '原创'
          }}{{ !isOriginal || isVisual(draft.kind) ? ' · ' + kinds[draft.kind] : '' }}</span
        >
      </button>
      <span class="spacer"></span>
      <HistoryButtons :can-undo="canUndo" :can-redo="canRedo" :composing="composing" @move="historyCommand" />
      <button class="quiet" v-if="conflict" @click="copyDraft">另存一份</button>
      <button v-else-if="status" class="quiet" @click="flush">{{ status }}</button>
      <button :disabled="busy" class="action" @click="preview">发布</button>
    </section>
    <section class="section writing">
      <div v-if="draft.writingPrompt" class="row writing-prompt">
        <p class="muted spacer">{{ draft.writingPrompt }}</p>
        <button aria-label="移除写作题" @click="delete draft.writingPrompt"><InkIcon name="x" /></button>
      </div>
      <button v-if="draft.from?.quote || draft.from?.placement" class="origin" @click="panel = 'reference'">
        <span
          >{{ draft.from.placement ? '来自插画' : ''
          }}{{ draft.from.placement && draft.from.quote ? ' · ' : '' }}{{ draft.from.quote }}</span
        ><InkIcon name="caret-right" />
      </button>
      <button v-if="studio.pending.length || studio.busy" class="quiet" @click="openStudio('results')">
        {{ studio.busy ? '生成中…' : '私人候选 · ' + studio.pending.length }} <InkIcon name="caret-right" />
      </button>
      <button v-if="readings.length" class="quiet" @click="panel = 'alternatives'">
        私人试读稿 · {{ readings.length }} <InkIcon name="caret-right" />
      </button>
      <div v-if="errorContext" class="row" role="alert">
        {{ errorContext }}<button @click="loadContext">重试</button>
      </div>
      <input
        class="book-title"
        aria-label="作品标题"
        v-model="draft.title"
        maxlength="160"
        :placeholder="draft.kind === 'discussion' ? '标题（留空取正文首句）' : '标题'"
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
        spellcheck="false"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        @focus="focused = true"
        @blur="focused = false"
        @compositionstart="compositionStart"
        @compositionend="compositionEnd"
        @keydown="historyKey"
        @beforeinput="beforeEdit"
        @input="edit"
        aria-label="正文"
        :placeholder="['illustration', 'comic'].includes(draft.kind) ? '画注（可选）' : '正文'"
        maxlength="500000"
      ></textarea>
    </section>
    <footer class="tools" :class="{ typing }">
      <PunctuationBar v-if="typing" :composing="composing" @insert="insertMark" />
      <button v-else @click="panel = 'chapters'" aria-label="章节"><InkIcon name="list-bullets" /></button>
      <button @pointerdown.prevent @click="$event.currentTarget.focus({ preventScroll: true }); openMedia()" aria-label="配图" :disabled="composing">
        <InkIcon name="images" /><span v-if="!typing">配图</span>
      </button>
      <template v-if="!typing">
        <button @click="panel = isOriginal ? 'archive' : 'reference'">
          <InkIcon name="stack" />{{ isOriginal ? '档案' : '参考' }}
        </button>
        <small>{{ chapter.body.trim().length }} 字</small>
      </template>
      <button v-if="permitted.ai" @pointerdown.prevent @click="startTrial" :disabled="composing" aria-label="助手">
        <InkIcon name="chat-teardrop-text" /><span v-if="!typing">助手</span>
      </button>
      <button v-if="typing" @mousedown.prevent @click="input.blur()" aria-label="收起键盘"><InkIcon name="caret-down" /></button>
    </footer>
    <Sheet
      :show="!!panel"
      :title="heading"
      :full="panel === 'trial'"
      :context="draft.title"
      :go-back="trialPanel?.back"
      @close="!busy && (panel = '')"
    >
      <template #leading v-if="trialPanel?.back">
        <button aria-label="上一级" @click="trialPanel.back"><InkIcon name="caret-left" /></button>
      </template>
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
          {{ i + 1 }}&emsp;{{ ch.title || draft.title || '无标题' }}<InkIcon name="pencil-line" />
        </button>
        <button class="subtle" @click="addChapter"><InkIcon name="plus" />新章节</button>
      </section>
      <DraftOptions
        v-else-if="panel === 'options'"
        v-model="draft"
        v-bind="{ context, book, worlds, isOriginal, isStory, permitted }"
        @select="selectWorld"
        @import="parse"
        @close="panel = ''"
      />
      <DraftSources v-else-if="panel === 'reference'" v-model="draft" :references="references" @close="panel = ''" />
      <ArchiveEditor v-else-if="panel === 'archive'" :draft="draft" :map-src="images[draft.map]" />
      <Trial
        v-else-if="panel === 'trial'"
        ref="trialPanel"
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
        <PublicationOptions
          v-model="draft"
          :chapters="draft.chapters"
          :objects="isOriginal ? draft.objects : cast"
          :inherited="context?.fandoms || book?.fandoms"
        />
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
          >公开摘录<textarea v-model="draft.excerpt" :placeholder="excerpt" maxlength="600"></textarea>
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
  min-height: calc(100dvh - var(--bar-height) - var(--safe-bottom));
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
.toolbar :deep(button[aria-label="撤销"]),
.toolbar :deep(button[aria-label="重做"]) {
  min-width: 40px;
  height: 44px;
  padding: 0;
}
.toolbar :deep(svg) { width: 20px; height: 20px; }
.section.toolbar { gap: 4px; }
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
  padding: 4px var(--gutter) var(--safe-bottom);
  font-size: 14px;
  background: var(--surface-workbench);
  position: sticky;
  bottom: 0;
}
.tools.typing {
  padding: 0 4px var(--safe-bottom);
  gap: 0;
}
.tools.typing > button {
  min-height: 48px;
  min-width: 46px;
}
.tools small {
  flex: none;
  font-variant-numeric: tabular-nums;
}
.tools button {
  gap: 4px;
  min-width: 40px;
  white-space: nowrap;
}
@media (max-width: 359px) {
  .tools:not(.typing) button:not(:first-child) svg {
    display: none;
  }
}
.ribbon {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.ribbon img {
  width: 60px;
  height: 60px;
  border-radius: 6px;
}
</style>
