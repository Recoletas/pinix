<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import { bindings } from '../../../../community/discovery.mjs'
import { worldGraph } from '../../../services/community/worldGraph'
import RelationGraph from '../../world/public/RelationGraph.vue'
import { readerArchive, authorship, roles, policyLabels } from '../../../../community/content.mjs'
import { splitParagraphs } from '@pinax/core/contracts/communityPublication'
import { visiblePictures } from '@pinax/core/contracts/communityPictures'
import ConnectionChoice from './ConnectionChoice.vue'
import Passage from '../../reading/public/Passage.vue'
import PublicationLinks from './PublicationLinks.vue'
import { changes } from '../../../services/writing/chapterPublication'
import { countWritingText } from '../../../../shared/writingTextMetrics'
const Atlas = defineAsyncComponent(() => import('../../world/public/Atlas.vue'))
const props = defineProps({ edition: Object, prior: Object, urls: Object, author: String })
const diff = computed(() => (props.prior ? changes(props.prior, props.edition) : []))
const rights = computed(() =>
  Object.keys(policyLabels)
    .filter((key) => props.edition.policy[key])
    .map((key) => policyLabels[key]),
)
function when(id) {
  return id ? '读完《' + props.edition.chapters.find((c) => c.id === id)?.title + '》后' : '发布即公开'
}
const readThrough = ref('')
const schedule = computed(() => ({
  '': '第一次打开',
  ...Object.fromEntries(props.edition.chapters.map((c) => [c.id, '读完 · ' + c.title])),
}))
const cards = ref([])
function reveal(id) {
  const card = cards.value.find(el => el.dataset.key === id)
  if (!card) return
  card.open = true
  card.scrollIntoView({ block: 'center' })
}
const simulation = computed(() => {
  const work = props.edition
  const ids = work.chapters.map((c) => c.id)
  const finished = new Set(ids.slice(0, ids.indexOf(readThrough.value) + 1))
  const seen = (_, chapter) => finished.has(chapter)
  const archive = readerArchive({ ...work, entities: bindings(work.connections || {}, work.id || 'preview') }, seen)
  const { objects } = archive
  const slots = new Map()
  for (const id of new Set(work.images.map((p) => p.chapter || ids[0]))) {
    for (const pic of visiblePictures(work, id, seen, objects)) {
      const key = id + ':' + (pic.after ?? -1)
      if (!slots.has(key)) slots.set(key, [])
      slots.get(key).push(pic)
    }
  }
  return { slots, archive, graph: worldGraph(archive) }
})
function disclosure(pic) {
  if (!pic.conceal) return when(pic.at)
  const requirements = new Set([
    pic.at,
    ...props.edition.objects.filter((o) => pic.links.includes(o.id)).map((o) => o.at),
  ])
  const last = props.edition.chapters.filter((c) => requirements.has(c.id)).at(-1)
  return when(last?.id) + ' · 随关联档案公开'
}
</script>
<template>
  <section class="proof stack">
    <div>
      <small
        >{{ author || '尚未登录' }} · {{ authorship[edition.ai] }} ·
        {{ edition.complete ? '已完结' : '连载中' }}</small
      >
      <h1>{{ edition.title }}</h1>
      <p v-if="edition.fandoms.length">{{ edition.fandoms.join(' × ') }} · 同人作品</p>
      <p>{{ edition.tags.join(' · ') }}</p>
      <p v-if="edition.credit">素材署名 · {{ edition.credit }}</p>
      <small>{{ rights.length ? rights.join('、') : '未开放二创、AI 使用或导出' }}</small>
    </div>
    <div v-if="prior" class="revision">
      <small>从已发布版修订 · 旧版保留</small>
      <p v-for="(line, i) in diff" :key="i">{{ line }}</p>
      <p v-if="!diff.length">章节未变</p>
    </div>
    <div>
      <h3>公开摘录</h3>
      <p>{{ edition.excerpt }}</p>
    </div>
    <div>
      <h3>正文 · {{ edition.chapters.length }} 章</h3>
      <div v-if="edition.images.length || edition.map || edition.objects.length" class="row">
        <small>读者所见</small>
        <ConnectionChoice v-model="readThrough" label="模拟阅读进度" :items="schedule" />
      </div>
      <Atlas v-if="simulation.archive.map" :archive="simulation.archive" :local-url="urls[edition.map]"
        :drawing="edition.map" @select="reveal" />
      <RelationGraph v-if="simulation.graph" :graph="simulation.graph" @pick="reveal" />
      <details v-for="c in edition.chapters" :key="c.id" class="chapter-sample">
        <summary>
          {{ c.title }}<small>{{ countWritingText(c.body).toLocaleString() }} 字</small>
        </summary>
        <template v-for="(line, i) in ['', ...splitParagraphs(c.body)]" :key="i">
          <p v-if="line" class="prose-preview"><Passage :text="line" /></p>
          <figure v-for="pic in simulation.slots.get(c.id + ':' + (i - 1))" :key="pic.placement">
            <img :src="urls[pic.id]" alt="章节插图" />
            <figcaption v-if="pic.caption">{{ pic.caption }}</figcaption>
          </figure>
        </template>
      </details>
    </div>
    <div>
      <h3>公开档案 · {{ edition.objects.length }} 项</h3>
      <details ref="cards" v-for="o in edition.objects" :key="o.id" :data-key="o.id">
        <summary>
          {{ o.name }}<small>{{ roles[o.kind] }}</small>
        </summary>
        <small>{{ when(o.at) }}</small>
        <p>{{ o.aliases.join('、') }}</p>
        <p>{{ o.text }}</p>
        <p>{{ o.visual }}</p>
        <p v-if="o.related.length">关联 · {{ edition.objects.filter(n => o.related.includes(n.id)).map(n => n.name).join('、') }}</p>
        <p v-if="Number.isFinite(o.x)">地图位置 · {{ o.x }}%，{{ o.y }}%</p>
        <p v-for="stage in o.reveals" :key="stage.at">
          {{ when(stage.at) }} · {{ stage.name }} {{ stage.aliases?.join('、') }} {{ stage.text }}
        </p>
      </details>
      <p v-for="fact in edition.facts" :key="fact.id">{{ fact.text }} · {{ when(fact.at) }}</p>
    </div>
    <PublicationLinks
      preview
      :model-value="edition.connections"
      :chapters="edition.chapters"
      :tags="edition.tags"
      :tag-at="edition.tagAt"
    />
    <div>
      <h3>公开图片 · {{ edition.images.length + Number(!!edition.cover) + Number(!!edition.map) }} 张</h3>
      <figure v-if="edition.cover">
        <img :src="urls[edition.cover]" alt="封面" />
        <figcaption>封面 · 发布即公开</figcaption>
      </figure>
      <figure v-if="edition.map">
        <img :src="urls[edition.map]" alt="底图" />
        <figcaption>底图 · {{ when(edition.mapAt) }}</figcaption>
      </figure>
      <figure v-for="pic in edition.images" :key="pic.placement">
        <img :src="urls[pic.id]" alt="章节插图" />
        <figcaption>
          {{ edition.chapters.find((c) => c.id === pic.chapter)?.title || '第一章' }} ·
          {{ pic.anchor ? '「' + pic.anchor.quote + '」之后' : '章首' }}
          <p>{{ pic.caption }}</p>
          <small>{{ disclosure(pic) }} · {{ pic.reference ? '可作试画参考' : '未开放试画参考' }}</small>
        </figcaption>
      </figure>
    </div>
  </section>
</template>
<style scoped>
.proof > div {
  padding-top: 16px;
  border-top: 1px solid var(--hairline-soft);
}
.proof > div:first-child {
  border: 0;
  padding-top: 0;
}
.proof p {
  margin: 8px 0;
  white-space: pre-wrap;
}
.proof .prose-preview {
  font: 17px/1.85 var(--font-body);
  text-indent: 2em;
  text-spacing-trim: trim-start;
}
.proof summary small {
  padding-left: 10px;
}
.proof figure {
  padding-block: 12px;
}
.proof figure img {
  width: 100%;
  max-height: 48dvh;
  object-fit: contain;
  border-radius: 6px;
}
.proof figcaption {
  margin-top: 8px;
}
.chapter-sample figcaption {
  text-align: center;
  font-size: 14px;
  color: var(--text-secondary);
}
</style>
