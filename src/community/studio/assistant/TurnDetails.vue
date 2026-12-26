<script setup>
import { computed, ref } from 'vue'
import { answerLines } from '../../../services/writing/answerSources'
import { options } from '../../shell/runtime/theme'
import InkIcon from '../../shell/ui/InkIcon.vue'
import SourceLines from '../../reading/public/SourceLines.vue'
const props = defineProps({
  session: Object,
  lookup: Object,
  turn: Object,
  turnId: String,
  compact: Boolean,
  overview: Boolean,
})
const issue = ref('')
const lines = computed(() => (props.overview && props.lookup?.groups.length ? answerLines(props.lookup) : []))
async function visit(match, id) {
  issue.value = ''
  props.lookup.view.select(id)
  try {
    await props.session.visit(match, props.turnId)
  } catch (e) {
    issue.value = e.message
  }
}
</script>
<template>
  <section v-if="lookup && (!compact || lines.length)" class="sources" :class="{ inline: compact }">
    <SourceLines
      v-if="lines.length"
      :lines="lines"
      :active="lookup.view.active"
      :compact="compact"
      :plain="options.pure || lookup.view.plain"
      @read="visit($event.match, $event.id)"
      @next="lookup.view.next($event)"
    />
    <template v-if="!compact">
      <button
        class="plain"
        v-if="lines.length && !options.pure"
        @click="lookup.view.toggle()"
      >
        {{ lookup.view.plain ? '突出原词' : '纯文字' }}
      </button>
      <small v-if="!lookup.records.length">这次回答没有调用查书工具。</small>
      <details v-else :open="!lines.length">
        <summary>查书记录 · {{ lookup.records.length }} 次<InkIcon name="caret-down" /></summary>
        <template v-for="item in lookup.records" :key="item.id">
          <template v-if="item.ok && item.terms">
            <div v-for="{ term, hits, more } in item.terms" :key="term" class="step">
              <span>{{ item.name }} · {{ term }}</span>
              <span v-if="hits.length" class="targets">
                <button
                  v-for="{ id, match } in hits"
                  :key="id"
                  :aria-label="'定位「' + term + '」' + id"
                  @click="visit(match, id)"
                >
                  {{ id }}<InkIcon name="arrow-up-right" />
                </button>
                <small v-if="more">另有匹配</small>
              </span>
              <small v-else>未找到</small>
            </div>
          </template>
          <div v-else class="step">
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
        </template>
        <button
          v-for="({ match, excerpt, chapter }, i) in lookup.passages"
          :key="i"
          type="button"
          :aria-label="'回到原文 ' + match.title + ' 第' + (i + 1) + '处'"
          @click="visit(match, 'R' + (i + 1))"
        >
          <small>R{{ i + 1 }} · {{ chapter }}<InkIcon name="arrow-right" /></small>
          <span>{{ excerpt }}</span>
        </button>
      </details>
    </template>
    <p v-if="issue" role="alert">{{ issue }}</p>
  </section>
  <small v-if="turn" class="receipt">
    <template v-if="turn.tokens"
      >{{ turn.tokens.toLocaleString() }} tokens{{ turn.usage?.partial ? ' · 部分回合' : '' }}</template
    >
    <template v-if="turn.usage?.rounds > 1"> · {{ turn.usage.rounds }} 轮</template>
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
.targets {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 73%;
}
.targets button {
  min-height: 44px;
  min-width: 46px;
  gap: 2px;
  padding: 0 5px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
}
.targets button svg {
  width: 12px;
  height: 12px;
}
.sources.inline {
  margin: 3px var(--gutter) 0;
}
.sources .plain {
  float: right;
  padding-left: 14px;
  min-height: 44px;
  font-size: 13px;
  color: var(--text-secondary);
}
.sources details > button {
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
  font-family: var(--prose);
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
