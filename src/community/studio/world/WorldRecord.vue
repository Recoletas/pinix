<script setup>
import { computed, ref } from 'vue'
import { addNote } from '../../../services/writing/manuscriptWorld'
import { recordLine, recordWitness, channels, claimText } from '../../../services/writing/worldEvidence'
const props = defineProps({
  entry: { type: Object, required: true },
  world: { type: Object, required: true },
  claim: Object,
  busy: Boolean,
})
const emit = defineEmits(['commit'])
const mode = ref('author_notes'),
  text = ref(''),
  actorId = ref(''),
  channel = ref('witnessed')
const choices = {
  author_notes: '作者私注',
  open_questions: '待定问题',
  rumor: '世界内说法',
  fact: '确认事实',
}
const statement = computed(() => props.claim || mode.value === 'rumor' || mode.value === 'fact')
const actors = computed(() => props.world.entries.filter((e) => e.type === 'character'))
function submit() {
  const { world, entry, claim } = props
  const observer = { actorId: actorId.value, channel: channel.value }
  if (claim) emit('commit', () => recordWitness(world, claim, observer))
  else if (statement.value)
    emit('commit', () => recordLine(world, entry, { ...observer, text: text.value, authority: mode.value }))
  else emit('commit', () => addNote(world, entry, mode.value, text.value))
}
</script>
<template>
  <form class="stack" @submit.prevent="submit">
    <p v-if="claim">{{ claim.subjectLabel }} · {{ claimText(claim) }}</p>
    <template v-else>
      <div class="world-choices">
        <button
          v-for="(label, key) in choices"
          :key="key"
          type="button"
          :aria-pressed="key === mode"
          @click="mode = key"
        >
          {{ label }}
        </button>
      </div>
      <textarea
        rows="3"
        required
        aria-label="补充内容"
        :placeholder="'关于' + entry.name + '…'"
        v-model="text"
      ></textarea>
    </template>
    <template v-if="statement && world.ctx.passage">
      <div class="source-line">
        <span>{{ world.ctx.paragraph }}</span>
      </div>
      <div v-if="actors.length">
        <small>谁在这里得知？</small>
        <div class="world-choices">
          <button v-if="!claim" type="button" :aria-pressed="!actorId" @click="actorId = ''">暂不记录</button>
          <button
            v-for="actor in actors"
            :key="actor.id"
            type="button"
            :aria-pressed="actorId === actor.id"
            @click="actorId = actor.id"
          >
            {{ actor.name
            }}<template v-if="actors.filter((a) => a.name === actor.name).length > 1">
              ·
              {{
                actor.aliases?.[0] || actor.author_notes?.slice(0, 12) || actors.indexOf(actor) + 1
              }}</template
            >
          </button>
        </div>
        <div v-if="actorId" class="world-choices">
          <button
            v-for="key in ['witnessed', 'heard', 'inferred']"
            :key="key"
            type="button"
            :aria-pressed="channel === key"
            @click="channel = key"
          >
            {{ channels[key] }}
          </button>
        </div>
      </div>
    </template>
    <button class="action" :disabled="busy || (claim ? !actorId : !text.trim())">
      {{ claim ? '记录见闻' : mode === 'fact' ? '确认为事实' : '保存' }}
    </button>
  </form>
</template>
