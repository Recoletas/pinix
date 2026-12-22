<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import { BookOpen, MapPin, Compass, Sparkles, Image as PictureIcon, SquarePen } from 'lucide-vue-next'
import { imageUrl, options, readLink, write } from './state'
import { roles } from '../../community/content.mjs'
import Sheet from './Sheet.vue'

const Atlas = defineAsyncComponent(() => import('./Atlas.vue'))
const props = defineProps({ row: Object })
const selected = ref('')
const activeTab = ref('overview')
const sourceParagraph = ref(null)
const emit = defineEmits(['jump', 'picture'])
defineExpose({
  show(id, detail = {}) {
    selected.value = id
    sourceParagraph.value = detail.paragraph ?? null
    activeTab.value = detail.mode === 'history' ? 'history' : 'overview'
  },
})
function revisit(e, line) {
  if (archive.value.id === props.row.id && line.chapter === props.row.chapter) {
    e.preventDefault()
    selected.value = ''
    emit('jump', line.paragraph)
  }
}
const archive = computed(() => props.row.references)
const entry = computed(() => archive.value?.objects.find((o) => o.id === selected.value))
const otherEntries = computed(() =>
  archive.value?.objects.filter(
    (o) => !o.unlockedHere && (props.row.kind !== 'analysis' || o.kind !== 'event'),
  ),
)
const events = computed(() => archive.value?.objects.filter((o) => o.kind === 'event') || [])
const facts = computed(
  () => archive.value?.facts.filter((f) => [f.subject, f.object].includes(selected.value)) || [],
)
const relatedObjects = computed(() => {
  if (!entry.value || !archive.value) return []
  const ids = new Set([
    ...(entry.value.related || []),
    ...facts.value.flatMap((f) => [f.subject, f.object]).filter(Boolean),
  ])
  ids.delete(entry.value.id)
  return archive.value.objects.filter((o) => ids.has(o.id))
})
const priorPassages = computed(() => {
  const list = entry.value?.passages || []
  if (!list.length) return []
  const currentRead = props.row.chapters?.find((c) => c.id === props.row.chapter)?.read
  if (currentRead || sourceParagraph.value == null || archive.value?.id !== props.row.id) return list
  return list.filter((line) => line.chapter !== props.row.chapter || line.paragraph <= sourceParagraph.value)
})
const newlyUnlocked = computed(() => {
  if (!archive.value) return { objects: [], facts: [] }
  return {
    objects: archive.value.objects.filter((o) => o.unlockedHere),
    facts: archive.value.facts.filter((f) => f.unlockedHere),
  }
})
const showTabs = computed(
  () => entry.value?.kind === 'person' && (facts.value.length > 0 || priorPassages.value.length > 0),
)
function origin(chapter, p) {
  const link = readLink(archive.value, chapter, archive.value.version)
  if (p != null) link.query.p = p
  return link
}
function pickObject(id) {
  selected.value = id
  activeTab.value = 'overview'
}
function pictureLink(pic) {
  const link = origin(pic.chapter, pic.after)
  link.query.picture = pic.placement
  return link
}
function revisitPicture(event, pic) {
  if (archive.value.id !== props.row.id || pic.chapter !== props.row.chapter) return
  event.preventDefault()
  selected.value = ''
  emit('picture', pic.placement)
}
function createFromEntry(intent = 'write') {
  const item = props.row
  const e = entry.value
  const root = archive.value.id
  const line = item.id === root && priorPassages.value.find((p) => p.chapter === item.chapter)
  const paragraph = sourceParagraph.value ?? line?.paragraph ?? null
  const from = {
    id: item.id,
    version: item.version,
    chapter: paragraph != null ? item.chapter : '',
    paragraph,
    quote: paragraph != null ? item.paragraphs[paragraph] : '',
  }
  const image =
    paragraph != null &&
    item.media.find((pic) => pic.after === paragraph && pic.links.includes(e.id) && pic.reference)
  selected.value = ''
  write({
    world: root,
    ...(e.kind === 'person' ? { mode: 'viewpoint', characters: [e.id] } : { mode: 'free', related: [e.id] }),
    kind: intent === 'draw' ? 'illustration' : 'side_story',
    intent,
    at: item.id === root ? item.chapter : '',
    from,
    referencePlacement: image?.placement || '',
    scenePrompt: e.visual || '',
  })
}
</script>
<template>
  <div v-if="archive?.objects.length" class="clues">
    <div v-if="newlyUnlocked.objects.length || newlyUnlocked.facts.length" class="unlocked-bar">
      <small class="unlocked-label"><Sparkles />本章解锁</small>
      <div class="unlocked-chips">
        <button
          v-for="o in newlyUnlocked.objects"
          :key="'u-obj-' + o.id"
          class="chip"
          @click="pickObject(o.id)"
        >
          {{ o.name }}
        </button>
        <button
          v-for="f in newlyUnlocked.facts.slice(0, 3)"
          :key="'u-fact-' + f.id"
          class="chip"
          @click="pickObject(f.subject)"
        >
          {{ f.name }} · 关系与经历
        </button>
      </div>
    </div>
    <template v-if="row.kind === 'analysis'">
      <Atlas v-if="archive.map && !options.pure" :archive="archive" @select="pickObject" />
      <button v-for="e in events" :key="e.id" class="point" @click="pickObject(e.id)">{{ e.name }}</button>
    </template>
    <nav v-if="otherEntries.length">
      <button v-for="o in otherEntries" :key="o.id" @click="pickObject(o.id)">{{ o.name }} ›</button>
    </nav>
    <Sheet :show="!!entry" :title="roles[entry?.kind]" @close="selected = ''">
      <section v-if="entry" class="stack archive-sheet">
        <div class="row">
          <h2>{{ entry.name }}</h2>
          <small v-if="entry.unlockedHere" class="badge-new">本章解锁</small>
        </div>
        <p>{{ entry.text }}</p>
        <div v-if="showTabs" class="line-tabs">
          <button :aria-pressed="activeTab === 'overview'" @click="activeTab = 'overview'">档案</button>
          <button :aria-pressed="activeTab === 'history'" @click="activeTab = 'history'">当前经历</button>
          <button
            v-if="priorPassages.length"
            :aria-pressed="activeTab === 'itinerary'"
            @click="activeTab = 'itinerary'"
          >
            沿行程回顾
          </button>
        </div>
        <template v-if="activeTab === 'overview'">
          <Atlas
            v-if="archive.map && Number.isFinite(entry.x) && !options.pure"
            :key="entry.id"
            :archive="archive"
            :focus="entry.id"
            @select="pickObject"
          />
          <div v-if="entry.pictures?.length && !options.pure" class="scene-gallery">
            <figure v-for="pic in entry.pictures" :key="pic.placement" class="scene-pic">
              <a
                :href="$router.resolve(pictureLink(pic)).href"
                :aria-label="'回到插图 · ' + (pic.caption || entry.name)"
                @click="revisitPicture($event, pic)"
              >
                <img :src="imageUrl(pic.url)" alt="" loading="lazy" />
              </a>
              <figcaption v-if="pic.caption">{{ pic.caption }}</figcaption>
            </figure>
          </div>
          <div v-if="relatedObjects.length" class="related-strip">
            <small class="section-label">已解锁关联</small>
            <div class="unlocked-chips">
              <button
                v-for="other in relatedObjects"
                :key="other.id"
                class="chip"
                @click="pickObject(other.id)"
              >
                {{ other.name }} ›
              </button>
            </div>
          </div>
          <template v-if="priorPassages.length && entry.kind !== 'person'">
            <small class="section-label">此前出现过的段落</small>
            <a
              v-for="line in priorPassages"
              :key="line.chapter + '-' + line.paragraph"
              :href="$router.resolve(origin(line.chapter, line.paragraph)).href"
              class="passage"
              @click="revisit($event, line)"
            >
              <small v-if="line.chapterTitle" class="line-chapter">{{ line.chapterTitle }}</small>
              {{ line.quote }} <span>回到原文 ›</span>
            </a>
          </template>
          <template v-if="facts.length && !showTabs">
            <small class="section-label">已解锁记录</small>
            <router-link v-for="fact in facts" :key="fact.id" :to="origin(fact.at)" class="fact">
              {{ fact.name }} · {{ fact.text }} <em v-if="fact.unlockedHere" class="badge-new">本章</em> ›
            </router-link>
          </template>
        </template>
        <template v-else-if="activeTab === 'history'">
          <small class="section-label">截至当前章节的经历与关系</small>
          <router-link v-for="fact in facts" :key="fact.id" :to="origin(fact.at)" class="fact-card">
            <small v-if="fact.chapterTitle" class="line-chapter">
              {{ fact.chapterTitle }}<em v-if="fact.unlockedHere" class="badge-new">本章解锁</em>
            </small>
            <span>{{ fact.name }} · {{ fact.text }} ›</span>
          </router-link>
          <p v-if="!facts.length" class="muted">当前进度尚无更多已解锁经历。</p>
          <div v-if="relatedObjects.length" class="related-strip">
            <small class="section-label">相关人物与地点</small>
            <div class="unlocked-chips">
              <button
                v-for="other in relatedObjects"
                :key="other.id"
                class="chip"
                @click="pickObject(other.id)"
              >
                {{ other.name }} ›
              </button>
            </div>
          </div>
        </template>
        <template v-else-if="activeTab === 'itinerary'">
          <small class="section-label"><Compass /> 沿行程回顾前文</small>
          <div class="itinerary-list">
            <a
              v-for="line in priorPassages"
              :key="line.chapter + '-' + line.paragraph"
              :href="$router.resolve(origin(line.chapter, line.paragraph)).href"
              class="passage"
              @click="revisit($event, line)"
            >
              <div class="itinerary-head">
                <small v-if="line.chapterTitle" class="line-chapter">{{ line.chapterTitle }}</small>
                <span v-for="pl in line.places || []" :key="pl.id" class="place-tag">
                  <MapPin />{{ pl.name }}
                </span>
              </div>
              {{ line.quote }} <span>回到这一段 ›</span>
            </a>
          </div>
        </template>
        <router-link v-if="!priorPassages.length && entry.at" class="link" :to="origin(entry.at)"
          ><BookOpen />回到《{{ archive.title }}》</router-link
        >
        <div v-if="row.policy?.fork && ['person', 'place'].includes(entry.kind)" class="row entry-actions">
          <button v-if="entry.kind === 'person'" class="subtle" @click="createFromEntry('write')">
            <SquarePen />以 TA 的视角创作
          </button>
          <button class="subtle" @click="createFromEntry('draw')">
            <PictureIcon />{{ entry.kind === 'person' ? '画人物' : '为这里画一幅画' }}
          </button>
          <button v-if="entry.kind === 'place'" class="quiet" @click="createFromEntry('write')">
            <SquarePen />在此地写故事
          </button>
        </div>
      </section>
    </Sheet>
  </div>
</template>
<style scoped>
.unlocked-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  margin-bottom: 10px;
  background: var(--archive-paper, var(--bg-tertiary));
  border: 1px solid var(--hairline-soft, var(--border));
  border-radius: var(--control-radius);
}
.unlocked-label,
.section-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-muted);
}
.unlocked-label svg,
.section-label svg {
  width: 13px;
  height: 13px;
}
.unlocked-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  padding: 4px 10px;
  font-size: 13px;
  border: 1px solid var(--border);
  border-radius: var(--control-radius);
  background: var(--bg-secondary);
  color: var(--text-primary);
}
.badge-new {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: var(--control-radius);
  background: var(--accent-light);
  color: var(--accent);
}
.scene-gallery {
  display: grid;
  gap: 10px;
}
.scene-pic {
  margin: 0;
}
.scene-pic a {
  display: block;
}
.scene-pic img {
  width: 100%;
  max-height: 220px;
  object-fit: cover;
  border-radius: var(--control-radius);
  border: 1px solid var(--border);
}
.scene-pic figcaption {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-muted);
}
.related-strip {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.line-chapter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-muted);
  font-size: 12px;
}
.itinerary-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.itinerary-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.place-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--archive-olive, var(--accent));
}
.place-tag svg {
  width: 12px;
  height: 12px;
}
.fact-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 10px;
  border-left: 2px solid var(--border);
  font-size: 14px;
  color: var(--text-secondary);
}
.passage {
  padding: 0 0 0 12px;
  border-left: 2px solid var(--border);
  font: 16px/1.85 var(--font-display);
}
.passage span {
  display: block;
  color: var(--accent);
  font: 14px/2 var(--font-interface);
}
.clues nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 18px;
  color: var(--text-secondary);
  font-size: 14px;
}
.point {
  border-left: 1px solid var(--border);
  display: flex;
  justify-content: start;
  padding-left: 16px;
  position: relative;
  margin-left: 5px;
}
.point:before {
  content: '';
  height: 7px;
  width: 7px;
  position: absolute;
  left: -4px;
  top: calc(50% - 3px);
  border-radius: 50%;
  background: var(--text-muted);
}
.fact {
  font-size: 14px;
  color: var(--text-secondary);
}
</style>
