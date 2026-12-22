<script setup>
import { computed, ref } from 'vue'
import { ArrowUpRight, PenLine, Image as Picture, Plus } from 'lucide-vue-next'
import { types } from '../../services/writing/manuscriptWorld'
import { mapPoint } from '../../../shared/sceneAnchors'
import { namesOf, sceneLinks } from '../../services/writing/worldPassages'
import { channels, claimText, keyOf } from '../../services/writing/worldEvidence'
import Pictures from './Pictures.vue'
const props = defineProps({
  entry: { type: Object, required: true },
  world: { type: Object, required: true },
  evidence: { type: Object, required: true },
})
const emit = defineEmits(['edit', 'jump', 'record', 'picture'])
const personal = ref(false)
const entryLabel = computed(() =>
  [types[props.entry.type] || '设定', ...namesOf(props.entry).filter((n) => n !== props.entry.name)].join(
    ' · ',
  ),
)
const scenes = computed(() => sceneLinks(props.world.ctx, props.entry))
const images = computed(() => props.world.photos.filter((p) => p.hash === props.entry.referenceHash))
const location = computed(() => props.entry.type === 'location' && mapPoint(props.entry.mapBinding))
const parts = computed(() =>
  [
    { label: '外观', text: props.entry.appearance },
    {
      label: '作者私注',
      text: [props.entry.author_notes, props.entry.kernelStatus === 'provisional' && props.entry.content]
        .filter(Boolean)
        .join('\n'),
    },
    {
      label: '已确认事实',
      text: props.entry.kernelStatus !== 'provisional' && props.entry.content,
      authority: 'fact',
    },
    { label: '世界内说法', text: props.entry.in_universe_notes, authority: 'rumor' },
    { label: '待解问题', text: props.entry.open_questions },
  ]
    .map((part) => ({
      ...part,
      lines: props.evidence.records.filter((record) => record.authority === part.authority),
    }))
    .filter((part) => part.text || part.lines.length),
)
</script>
<template>
  <div v-if="entry.type === 'character'" class="world-tabs">
    <button :aria-pressed="!personal" @click="personal = false">作者视角</button>
    <button :aria-pressed="personal" @click="personal = true">人物所知</button>
  </div>
  <template v-if="personal">
    <p class="world-group muted">
      {{ world.ctx.storyAt === null ? '截至当前段落' : '故事时序 ' + world.ctx.storyAt + ' · 截至当前段落' }}
    </p>
    <div v-if="!evidence.known.length" class="world-empty">尚无依据</div>
    <article v-for="item in evidence.known" :key="JSON.stringify(item.claim)" class="world-block">
      <small>{{ channels[item.channel] }} · {{ item.passage.title }}</small>
      <p>
        {{ item.claim.subjectKey !== keyOf(world, entry) ? item.claim.subjectLabel + ' · ' : ''
        }}{{ claimText(item.claim) }}
      </p>
      <button class="source-line" @click="emit('jump', item.passage.anchor)">
        <span>{{ item.passage.quote }}</span
        ><ArrowUpRight />
      </button>
    </article>
  </template>
  <template v-else>
    <div class="world-meta">
      <small>{{ entryLabel }}</small>
      <button v-if="types[entry.type]" @click="emit('edit')"><PenLine />编辑</button>
      <button class="link" @click="emit('record')"><Plus />补一句</button>
    </div>
    <div v-if="!parts.length"><small>可先补一句私注，确定后再记为事实。</small></div>
    <section class="world-block" v-for="part in parts" :key="part.label">
      <h3>{{ part.label }}</h3>
      <p v-if="part.text">{{ part.text }}</p>
      <div class="world-record" v-for="line in part.lines" :key="line.id">
        <p>
          {{ line.subjectKey !== keyOf(world, entry) ? line.subjectLabel + ' · ' : '' }}{{ claimText(line) }}
        </p>
        <div class="world-meta">
          <button class="link" v-if="line.anchor" @click="emit('jump', line.anchor)">
            {{ line.passage?.title || '原句' }}<ArrowUpRight />
          </button>
          <span class="spacer"></span>
          <button
            v-if="world.ctx.passage && world.entries.some((e) => e.type === 'character')"
            @click="emit('record', line)"
          >
            记为见闻
          </button>
        </div>
      </div>
    </section>
    <button v-if="entry.privateSource" class="link" @click="emit('jump', entry.privateSource)">
      回到建卡原句<ArrowUpRight />
    </button>
    <section v-if="['character', 'location'].includes(entry.type)" class="world-block">
      <p v-if="location?.name">{{ location.name }}</p>
      <button class="link" @click="emit('picture')">
        <Picture />{{ entry.type === 'character' ? '造型参考' : '地点简图'
        }}{{ images.length ? ' · 更换' : '' }}
      </button>
      <Pictures v-if="images.length" :photos="images" />
    </section>
    <section v-if="scenes.length" class="world-block">
      <h3>相关场景</h3>
      <button
        v-for="scene in scenes"
        :key="scene.chapterId + scene.unitId"
        class="world-result"
        @click="emit('jump', scene)"
      >
        <span>{{ scene.title }} {{ scene.time }}</span
        ><ArrowUpRight />
      </button>
    </section>
  </template>
</template>
