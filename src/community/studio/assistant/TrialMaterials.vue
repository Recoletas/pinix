<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed } from 'vue'
import { claimText } from '../../../services/writing/worldEvidence'
import { preview } from '../../shell/runtime/scope'
const props = defineProps({ trial: { type: Object, required: true } })
const { evidence, checking, marked, excerpt, quota, before, after, sending, reveal } = props.trial
const materials = computed(() =>
  evidence.value.sources
    .map((source, i) => ({
      source,
      i,
      issue: checking.value ? evidence.value.issues.find((item) => item.source === source) : null,
    }))
    .sort((a, b) => Number(!!b.issue) - Number(!!a.issue)),
)
</script>
<template>
  <div v-if="!checking || quota">
    <template v-for="side in ['before', 'after']" :key="side">
      <div class="trial-option" v-if="excerpt[side]">
        <details>
          <summary>{{ side === 'before' ? '上文' : '下文' }} · {{ excerpt[side].length }} 字符</summary>
          <p class="trial-text">{{ excerpt[side] }}</p>
        </details>
        <label v-if="side === 'before'"
          >附上<input type="checkbox" v-model="before" aria-label="附上上文" :disabled="sending"
        /></label>
        <label v-else
          >附上<input type="checkbox" v-model="after" aria-label="附上下文" :disabled="sending"
        /></label>
      </div>
    </template>
  </div>
  <div v-if="evidence.sources.length">
    <article class="trial-option" v-for="{ source, i, issue } in materials" :key="i">
      <div>
        <template v-if="issue">
          <h3>{{ issue.other ? '设定互相矛盾' : '明确矛盾' }}</h3>
          <p v-if="issue.other">{{ claimText(issue.other) }}</p>
          <p v-else-if="issue.quote !== excerpt.text.trim()">「{{ issue.quote }}」</p>
        </template>
        <p>{{ source.payload.text }}</p>
        <button class="source-line" type="button" :disabled="sending" @click="reveal(source)">
          <span>{{ source.passage.title }} · {{ source.passage.quote }}</span
          ><InkIcon name="arrow-up-right" />
        </button>
      </div>
      <label
        ><input
          type="checkbox"
          :aria-label="'附上材料 ' + (i + 1)"
          v-model="marked"
          :value="i"
          :disabled="sending || (!marked.includes(i) && marked.length >= 6)"
      /></label>
    </article>
    <small class="muted" v-if="!preview"
      >{{ checking ? '勾选要复核的依据' : '可勾选随附设定' }}，最多六条。出处原文留在本机。</small
    >
  </div>
</template>
<style scoped>
.trial-text {
  white-space: pre-wrap;
  font-family: var(--font-body);
}
.trial-option {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  border-bottom: 1px solid var(--hairline-soft);
}
.trial-option > div,
.trial-option > details {
  min-width: 0;
  flex: 1;
}
.trial-option > div {
  padding-top: 10px;
}
.trial-option label,
summary {
  min-height: 44px;
  line-height: 44px;
  font-size: 14px;
}
.trial-option label {
  min-width: 44px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  color: var(--text-secondary);
}
.trial-option input {
  margin: 0;
}
</style>
