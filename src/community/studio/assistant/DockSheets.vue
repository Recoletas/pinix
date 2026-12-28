<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import Sheet from '../../shell/ui/Sheet.vue'
import AssistantModels from '../public/AssistantModels.vue'
import Discussion from './Discussion.vue'
import TurnDetails from './TurnDetails.vue'
import TrialMaterials from './TrialMaterials.vue'
import ReviewChanges from './ReviewChanges.vue'
const CreativeTools = defineAsyncComponent(() => import('../art/CreativeTools.vue'))
const props = defineProps({
  chapter: Object, selection: Object, matches: Function, apply: Function,
  photos: Function, jump: Function, turn: { type: Object, required: true }, changes: Array,
})
const { trial, conversation, session, chat, ask, panel, reply, canApply, dismissPanel } = props.turn
const child = ref()
const sheetTitle = computed(
  () =>
    child.value?.title ||
    {
      full: '助手',
      refs: '本次引用',
      cited: '本次引用',
      model: '选择模型',
      compare: '对照修改',
      snapshot: '本次回复',
    }[panel.value],
)
</script>
<template>
  <Sheet
    :show="!!panel"
    :title="sheetTitle"
    :full="panel === 'full'"
    :context="chapter.value.title"
    :stretch="panel === 'refs' || panel === 'compare'"
    :go-back="child?.back"
    @close="dismissPanel"
  >
    <template v-if="child?.back" #leading
      ><button aria-label="上一级" @click="child.back"><InkIcon name="caret-left" /></button
    ></template>
    <CreativeTools
      v-if="panel === 'full'"
      ref="child"
      start="trial"
      :chapter="chapter"
      :selection="selection"
      :matches="matches"
      :apply-trial="apply"
      :jump="jump"
      :apply="photos"
      :controller="trial"
      :conversation="conversation"
    />
    <AssistantModels
      v-else-if="panel === 'model'"
      ref="child"
      :session="session"
      :picture="ask && !!chat.frame"
      @detach="chat.frame = ''"
      @close="dismissPanel"
    />
    <Discussion
      v-else-if="panel === 'refs' && ask"
      ref="child"
      :session="session"
      :chapter="chapter"
      :selection="selection"
      :conversation="conversation"
      v-model:secret="session.secret"
      references-only
      @done="dismissPanel"
    />
    <section v-else-if="panel === 'snapshot'" class="stack sent-context">
      <small>{{ ask ? chat.reply.question : '原文' }}</small>
      <p v-if="!ask">{{ session.excerpt.text || session.excerpt.before }}</p>
      <p>{{ reply }}</p>
    </section>
    <section v-else-if="panel === 'cited' && chat.reply" class="stack sent-context">
      <h3>{{ chat.reply.question }}</h3>
      <TurnDetails :lookup="chat.reply.lookup" :session="session" :turn-id="chat.reply.id" />
      <strong v-if="chat.reply.excerpts.length && chat.reply.lookup">随问题发送</strong>
      <article v-for="([name, text], index) in chat.reply.excerpts" :key="index">
        <small>{{ name }}</small>
        <p>{{ text }}</p>
      </article>
      <img v-if="chat.reply.picture" :src="chat.reply.picture" alt="本次附图" />
      <footer class="receipt-info">
        <small>{{
          [
            chat.reply.provider,
            chat.reply.model,
            chat.reply.elapsedMs && (chat.reply.elapsedMs / 1000).toFixed(1) + ' 秒',
          ]
            .filter(Boolean)
            .join(' · ')
        }}</small>
        <TurnDetails :turn="chat.reply" />
      </footer>
    </section>
    <section v-else-if="panel === 'refs' && session.excerpt" class="stack trial-refs">
      <p v-if="session.excerpt.text">{{ session.excerpt.text }}</p>
      <small v-if="session.checking && !session.evidence.sources.length"
        >本段还没有能核实的事实或人物见闻。</small
      >
      <TrialMaterials :trial="trial" />
      <button class="action" @click="dismissPanel">完成</button>
    </section>
    <section v-else-if="panel === 'compare' && session.candidate" class="stack">
      <ReviewChanges v-if="session.mode === 'rewrite'" :original="session.excerpt.text" :parts="changes"
        :proposal="session.candidate.text" :pending="session.applying" :disabled="!canApply" @adopt="session.adopt" />
      <template v-else>
        <label>建议文字<textarea v-model="session.candidate.text" rows="6" spellcheck="false" /></label>
        <button class="action" :disabled="!canApply || !session.candidate.text.trim()" @click="session.adopt">
          插入正文
        </button>
      </template>
      <p v-if="session.error" role="alert">{{ session.error }}</p>
    </section>
  </Sheet>
</template>
<style scoped>
.receipt-info {
  display: grid;
  gap: 6px;
  padding-top: 14px;
  border-top: 1px solid var(--hairline-soft);
  color: var(--text-secondary);
}
.sent-context img {
  max-width: 100%;
  max-height: 40dvh;
  object-fit: contain;
}
.sent-context p {
  font: 16px/1.75 var(--font-body);
  margin-top: 4px;
}
.sent-context p,
.original,
.trial-refs p {
  white-space: pre-wrap;
}
</style>
