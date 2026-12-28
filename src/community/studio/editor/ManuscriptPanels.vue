<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useRouter } from 'vue-router'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { options, saveOptions } from '../../shell/runtime/theme'
import { countWritingText } from '../../../../shared/writingTextMetrics'
import ReadingType from '../../reading/public/ReadingType.vue'
import { locationFor } from '../public/locations'
import Sheet from '../../shell/ui/Sheet.vue'
import { showInArchive } from '../../world/public/worldChoice'
const CollectNote = defineAsyncComponent(() => import('./CollectNote.vue'))
const FindPassage = defineAsyncComponent(() => import('./FindPassage.vue'))
const FindEntry = defineAsyncComponent(() => import('./FindEntry.vue'))
const ChapterNotes = defineAsyncComponent(() => import('./ChapterNotes.vue'))
const WorldLookup = defineAsyncComponent(() => import('../world/WorldLookup.vue'))
const CreativeTools = defineAsyncComponent(() => import('../art/CreativeTools.vue'))
const props = defineProps({ manuscript: Object, tools: Object })
defineEmits(['mode'])
const router = useRouter()
const {
  bookId,
  chapterId,
  isNote,
  entry,
  title,
  input,
  composing,
  saving,
  text,
  count,
  updatePhotos,
  copyText,
  setScene,
} = props.manuscript
const {
  tool,
  selection,
  panel,
  draftTitle,
  loading,
  problem,
  resumeTyping,
  chapters,
  panelTitle,
  pictureMode,
  saveNow,
  close,
  jump,
  show,
  submitTitle,
  addNote,
  matches,
  applyTrial,
  deleteChapter,
} = props.tools
const stats = computed(() => {
  const { start, end } = selection.value
  const selected = countWritingText(text.value.slice(start, end))
  const lines = text.value.split('\n').filter((s) => s.trim()).length
  const all = chapters.value.reduce((n, c) => n + c.count, 0)
  return [
    count.value.toLocaleString() + ' 字',
    lines + ' 段',
    selected && '选中 ' + selected.toLocaleString() + ' 字',
    all > count.value && '全书 ' + all.toLocaleString() + ' 字',
  ]
    .filter(Boolean)
    .join(' · ')
})
</script>

<template>
  <Sheet
    :show="!!panel"
    :title="panelTitle"
    :return-focus="resumeTyping ? input : null"
    :full="panel === 'pictures' && tool?.chat"
    :context="title"
    :stretch="['chapters', 'notes', 'world', 'find'].includes(panel) || tool?.stretch"
    :go-back="tool?.back"
    @close="close"
  >
    <template v-if="tool?.back" #leading>
      <button class="tool-back" aria-label="上一级" @click="tool.back"><InkIcon name="caret-left" /></button>
    </template>
    <section v-if="panel === 'type'" class="stack">
      <ReadingType
        @commit="saveOptions"
        v-model:face="options.face"
        v-model:font="options.font"
        v-model:leading="options.leading"
        :novel="isNote ? undefined : options"
      />
    </section>
    <WorldLookup
      v-else-if="panel === 'world'"
      ref="tool"
      :chapter="entry"
      :selection="selection"
      :jump="jump"
      @scene="setScene"
    />
    <CreativeTools
      v-else-if="panel === 'pictures'"
      ref="tool"
      :start="pictureMode"
      :chapter="entry"
      :selection="selection"
      :matches="matches"
      :apply-trial="applyTrial"
      :apply="updatePhotos"
      :jump="jump"
    />
    <FindPassage
      v-else-if="panel === 'find'"
      ref="tool"
      :chapter="entry"
      :jump="jump"
      @replace="$emit('mode', 'replace', $event)"
      @close="close"
    />
    <template v-else-if="panel === 'chapters'">
      <button class="quiet" @click="panel = 'find'"><InkIcon name="magnifying-glass" />查找正文</button>
      <FindEntry :chapters="chapters" :current="chapterId" @choose="router.replace(locationFor($event))" />
    </template>
    <form v-else-if="panel === 'rename' || panel === 'new'" class="stack" @submit.prevent="submitTitle">
      <input aria-label="章名" placeholder="章名" v-model="draftTitle" maxlength="120" />
      <button class="action" :disabled="loading || !draftTitle.trim()">
        {{ panel === 'rename' ? '保存' : '开始写作' }}
      </button>
    </form>
    <CollectNote
      v-else-if="panel === 'collect'"
      ref="tool"
      :note="entry"
      @back="panel = 'more'"
      @saved="(id, entryId) => showInArchive(router, id, entryId)"
    />
    <ChapterNotes v-else-if="panel === 'notes'" ref="tool" :book-id="bookId" :chapter="entry" :jump="jump" :insert="addNote" />
    <div v-else-if="panel === 'more'" class="writing-actions">
      <small>{{ stats }}</small>
      <div class="chapter-tools">
        <button @click="$emit('mode', 'focus')"><InkIcon name="corners-out" />专注写作</button>
        <button @click="$emit('mode', 'replace')"><InkIcon name="swap" />查找替换</button>
        <button @click="show('type')"><InkIcon name="text-aa" />正文排版</button>
      </div>
      <button v-if="isNote && entry.seq" @click="show('collect')">
        <InkIcon name="book-open-text" />收为设定
      </button>
      <button :disabled="saving || composing" @click="saveNow"><InkIcon name="check" />保存到本机</button>
      <button v-if="!isNote" @click="show('find')"><InkIcon name="magnifying-glass" />查找正文</button>
      <button v-if="!isNote" @click="show('rename')"><InkIcon name="pencil-line" />修改章名</button>
      <button
        v-if="!isNote"
        class="divide"
        @click="router.push({ path: '/writing/relay', query: { book: bookId } })"
      >
        <InkIcon name="devices" />电脑接力
      </button>
      <button
        v-if="!isNote"
        @click="
          router.push({
            path: '/writing/release/' + encodeURIComponent(bookId),
            query: { chapter: chapterId },
          })
        "
      >
        <InkIcon name="paper-plane-right" />选章发布
      </button>
      <button :disabled="!text" @click="copyText">
        <InkIcon name="download-simple" />导出{{ isNote ? '速记' : '本章' }} TXT
      </button>
      <button v-if="!isNote" class="danger divide" @click="deleteChapter">
        <InkIcon name="trash" />删除本章
      </button>
    </div>
    <p role="alert" v-if="problem">{{ problem }}</p>
    <template #footer>
      <button v-if="panel === 'chapters'" class="link append" @click="show('new')">
        <InkIcon name="plus" />新建章节
      </button>
    </template>
  </Sheet>
</template>

<style scoped>
.chapter-tools {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0 10px;
}
.writing-actions .chapter-tools button {
  flex-direction: column;
  justify-content: center;
  gap: 7px;
  min-height: 74px;
  padding: 8px 0;
  border-radius: var(--control-radius);
  background: var(--paper-fold);
  font: 500 14px/1.4 var(--font-interface);
}
.chapter-tools svg {
  color: inherit;
  width: 23px;
  height: 23px;
}
.writing-actions .divide {
  border-top: 1px solid var(--hairline-soft);
  border-radius: 0;
  margin-top: 6px;
}
.sheet header .tool-back {
  margin-left: -12px;
  margin-right: 0;
}
.append {
  margin-top: 8px;
  flex: none;
}
</style>
