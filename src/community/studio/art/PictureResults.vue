<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, inject, ref, watch } from 'vue'
import { ImagePreview } from 'vant'
import { pictureIndex } from '@pinax/core/contracts/communityPictures'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import PictureAnchor from './PictureAnchor.vue'
import { api } from '../../shell/runtime/session'
import { notice } from '../../shell/runtime/navigation'

const props = defineProps({
  studio: Object,
  draft: Object,
  picturePositions: Map,
  context: Object,
  adopt: Function,
})
const emit = defineEmits(['back', 'again'])
const chosen = ref(''),
  frames = ref({}),
  opening = inject('pinixSheetPreview'),
  working = ref(false),
  moving = ref()
const jobs = computed(() => props.studio.pending)
const drawings = computed(() => jobs.value.filter((j) => j.kind === 'draw' && j.state === 'ready'))
const notes = computed(() => jobs.value.filter((j) => j.kind !== 'draw' || j.state !== 'ready'))
const section = ref('')
const showArt = computed(
  () =>
    drawings.value.length &&
    (!notes.value.length || (section.value ? section.value === 'art' : drawings.value[0] === jobs.value[0])),
)
const current = computed(() => drawings.value.find((j) => j.id === chosen.value) || drawings.value[0])
const position = computed(() => {
  const original = current.value?.details
  if (!original) return -1
  if (moving.value) return pictureIndex(props.picturePositions.get(moving.value.chapter), moving.value)
  if (!props.picturePositions.has(original.chapter)) return -1
  if (original.after == null && original.hash !== sha256HexOfText(props.context?.quote || '')) return -1
  return pictureIndex(props.picturePositions.get(original.chapter), original)
})
const target = computed(() => moving.value?.chapter || current.value?.details.chapter)
const targetChapter = computed(() => props.draft.chapters.find((c) => c.id === target.value))
const src = computed(() => frames.value[current.value?.id])
const gallery = computed(() => drawings.value.filter((d) => frames.value[d.id]))
watch(
  () => current.value?.id,
  () => {
    moving.value = null
  },
)
async function load(id) {
  try {
    frames.value[id] = (await api('/visual/' + id + '/image')).data
  } catch (e) {
    notice(e.message)
  }
}
watch(
  drawings,
  (rows) => {
    for (const row of rows) if (!frames.value[row.id]) void load(row.id)
  },
  { immediate: true },
)
function move() {
  moving.value = { chapter: targetChapter.value?.id || props.draft.chapters[0].id }
}
async function accept() {
  working.value = true
  try {
    await props.adopt(current.value, target.value, position.value)
  } catch (e) {
    notice(e.message)
  } finally {
    working.value = false
  }
}
function again(kind) {
  emit('again', kind, {
    candidate: current.value.id,
    src: src.value,
    chapter: target.value,
    after: position.value,
  })
}
const titles = { draw: '试画', write: '看图试读', compare: '对照原文' }
</script>
<template>
  <section class="stack">
    <div class="row">
      <button class="quiet" @click="emit('back')"><InkIcon name="caret-left" />配图</button>
      <button class="quiet" @click="studio.refresh"><InkIcon name="arrows-clockwise" />刷新结果</button>
    </div>
    <small v-if="studio.error" role="alert">{{ studio.error }}</small>
    <small v-if="studio.busy" role="status">生成中，可以先回正文。稍后在这里查看结果。</small>
    <p v-else-if="!jobs.length">还没有候选。</p>
    <div v-if="drawings.length && notes.length" class="line-tabs">
      <button :aria-pressed="!!showArt" @click="section = 'art'">试画 · {{ drawings.length }}</button>
      <button :aria-pressed="!showArt" @click="section = 'notes'">
        {{ notes.every((j) => j.kind === 'compare') ? '原文对照' : '其他结果' }} · {{ notes.length }}
      </button>
    </div>
    <template v-if="current && showArt">
      <button v-if="src" class="art" aria-label="放大候选" @click="opening = true">
        <img :src="src" alt="私人试画" />
      </button>
      <button v-else class="subtle" @click="load(current.id)">读取候选图片</button>
      <div v-if="drawings.length > 1" class="comparison">
        <button
          v-for="(d, i) in drawings"
          :key="d.id"
          :disabled="working"
          :aria-pressed="current.id === d.id"
          @click="chosen = d.id"
        >
          <img v-if="frames[d.id]" :src="frames[d.id]" :alt="'候选 ' + (i + 1)" />
        </button>
      </div>
      <div>
        <p class="original">{{ current.details.quote }}</p>
        <small
          >{{ current.result.model }} · {{ Math.ceil(current.result.ms / 1000) }} 秒{{
            current.result.tokens ? ' · 用量 ' + current.result.tokens : ''
          }}</small
        >
      </div>
      <small v-if="position === -1" role="alert">原段已变，请重新选位置。</small>
      <div v-if="moving">
        <select
          v-if="draft.chapters.length > 1"
          aria-label="放入章节"
          v-model="moving.chapter"
          @change="moving = { chapter: moving.chapter }"
        >
          <option v-for="(c, i) in draft.chapters" :key="c.id" :value="c.id">
            {{ c.title || '第 ' + (i + 1) + ' 章' }}
          </option>
        </select>
        <PictureAnchor v-model="moving" :lines="picturePositions.get(moving.chapter) || []" />
      </div>
      <div class="row">
        <button class="quiet" :disabled="working" @click="studio.dismiss(current.id)">弃用</button>
        <button class="quiet" :disabled="working" @click="moving ? (moving = null) : move()">
          {{ moving ? '恢复原位' : '选位置' }}
        </button>
        <button class="action" :disabled="!src || working || position === -1" @click="accept">
          {{
            position == null
              ? '放入章首'
              : position === -1
                ? '放入草稿'
                : '放入第 ' + (position + 1) + ' 段后'
          }}
        </button>
      </div>
      <div v-if="position !== -1 && src" class="row">
        <button class="quiet" v-if="studio.tasks.vision" @click="again('compare')">对照原文</button>
        <button class="quiet" v-if="studio.tasks.drawing?.reference" @click="again('draw')">
          参考这张再画
        </button>
      </div>
      <ImagePreview
        v-if="opening"
        v-model:show="opening"
        :images="gallery.map((d) => frames[d.id])"
        :start-position="gallery.indexOf(current)"
        :overlay-style="{ background: '#08090b' }"
        :loop="false"
        :close-on-popstate="false"
        @change="(i) => (chosen = gallery[i].id)"
      />
    </template>
    <article class="note" v-for="job in showArt ? [] : notes" :key="job.id">
      <div class="row">
        <strong>{{ titles[job.kind] }}</strong>
        <button v-if="job.state !== 'running'" class="quiet" @click="studio.dismiss(job.id)">移除</button>
      </div>
      <p class="original">{{ job.details.quote }}</p>
      <p v-if="job.state === 'failed'" role="alert">{{ job.result.message }}</p>
      <template v-if="job.state === 'ready'">
        <p>{{ job.result.text }}</p>
        <small
          >{{ job.result.model }} · {{ Math.ceil(job.result.ms / 1000) }} 秒{{
            job.result.tokens ? ' · 用量 ' + job.result.tokens : ''
          }}</small
        >
      </template>
    </article>
  </section>
</template>
<style scoped>
.art,
.comparison button {
  display: block;
  padding: 0;
  border-radius: 6px;
  overflow: hidden;
  background: var(--surface-workbench-muted);
}
.art img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 38dvh;
  object-fit: contain;
}
.comparison {
  display: flex;
  gap: 8px;
  overflow: auto;
}
.comparison button {
  flex: none;
  width: min(36%, 148px);
  padding: 3px;
  border: 2px solid transparent;
  background: transparent;
}
.comparison img {
  display: block;
  max-height: 12dvh;
  object-fit: cover;
  width: 100%;
  border-radius: 4px;
}
.comparison [aria-pressed='true'] {
  border-color: var(--accent);
}
.row {
  flex-wrap: wrap;
}
.stack:has(.comparison) .art img {
  max-height: 29dvh;
}
.row:has(.action) .action {
  padding-inline: 12px;
}
.row:has(.action) .quiet {
  padding-inline: 0;
}

.original {
  font: 16px/1.75 var(--font-body);
  border-left: 2px solid var(--border);
  padding-left: 12px;
  margin: 0 0 8px;
}
.note {
  border-top: 1px solid var(--hairline-soft);
  padding: 8px 0;
}
.note p:not(.original) {
  font-size: 15px;
  line-height: 1.75;
}
.note strong {
  font-size: 14px;
}
</style>
