<script setup>
import { ref } from 'vue'
import InkIcon from '../InkIcon.vue'
const props = defineProps({ session: Object, lookup: Object, turn: Object, turnId: String })
const issue = ref('')
async function visit(match) {
  try {
    await props.session.visit(match, props.turnId)
  } catch (e) {
    issue.value = e.message
  }
}
</script>
<template>
  <section v-if="lookup" class="sources">
    <details open>
      <summary>查书记录 · {{ lookup.records.length }} 次<InkIcon name="caret-down" /></summary>
      <div v-for="item in lookup.records" :key="item.id" class="step">
        <span
          >{{ item.name
          }}<template v-if="item.query && item.name !== '读原段'"> · {{ item.query }}</template></span
        >
        <small>{{
          item.error ||
          (!item.ok
            ? '未完成'
            : item.cards?.join('、') || (item.refs.length ? item.refs.length + ' 处' : '未找到'))
        }}</small>
      </div>
    </details>
    <button
      v-for="({ match, excerpt }, i) in lookup.passages"
      :key="i"
      type="button"
      :aria-label="'回到原文 ' + match.title + ' 第' + (i + 1) + '处'"
      @click="visit(match)"
    >
      <small>{{ match.title }}<InkIcon name="arrow-right" /></small>
      <span>{{ excerpt }}</span>
    </button>
    <p v-if="issue" role="alert">{{ issue }}</p>
  </section>
  <small v-if="turn" class="receipt">
    <template v-if="turn.tokens"
      >{{ turn.tokens.toLocaleString() }} tokens{{ turn.usage?.partial ? ' · 部分回合' : '' }}</template
    >
    <template v-if="turn.usage?.inputTokens != null">
      · 输入 {{ turn.usage.inputTokens.toLocaleString() }}</template
    >
    <template v-if="turn.usage?.cached != null">（含缓存 {{ turn.usage.cached.toLocaleString() }}）</template>
    <template v-if="turn.usage?.outputTokens != null">
      · 输出 {{ turn.usage.outputTokens.toLocaleString() }}</template
    >
  </small>
</template>
<style scoped>
.sources {
  text-align: left;
  font-size: 14px;
  margin: 4px 0 12px;
}
.sources .step,
.sources summary,
.sources small {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  overflow-wrap: anywhere;
}
.sources summary {
  min-height: 44px;
  font-weight: 600;
  cursor: pointer;
}
.sources svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.sources details[open] summary svg {
  transform: rotate(180deg);
}
.sources .step {
  min-height: 30px;
  color: var(--text-secondary);
}
.sources button {
  display: block;
  width: 100%;
  text-align: left;
  height: auto;
  border-top: 1px solid var(--hairline-soft);
  padding: 11px 0;
  font-size: 15px;
}
.sources button span {
  display: block;
  line-height: 1.78;
  font-family: var(--font-reading, serif);
  overflow-wrap: anywhere;
}
.sources small,
.receipt {
  color: var(--text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.sources button small {
  margin-bottom: 4px;
}
.receipt:empty {
  display: none;
}
</style>
