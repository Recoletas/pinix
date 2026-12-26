<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { options } from '../shell/runtime/theme'
defineProps({ cast: Array, graph: Boolean, brief: Boolean, preview: Boolean })
const all = defineModel('expanded', { type: Boolean, default: false })
defineEmits(['pick', 'chart'])
</script>

<template>
  <section v-if="cast.length" class="ensemble">
    <div class="row">
      <h3 class="spacer">
        {{ cast.length > 1 ? '群像' : '人物' }}<small v-if="!brief">{{ cast.length }}</small>
      </h3>
      <button v-if="graph" class="chart" @click="$emit('chart')">
        <InkIcon name="graph" />人物关系<InkIcon name="caret-right" />
      </button>
    </div>
    <slot />
    <div
      v-if="!preview || all"
      class="cast"
      :class="{ brief, solo: cast.length === 1 || options.font >= 22 }"
    >
      <button
        v-for="{ entry, alias, names, bond } in brief && !all ? cast.slice(0, 2) : cast"
        :key="entry.id"
        class="role"
        @click="$emit('pick', entry.id)"
      >
        <span class="row">
          <strong
            >{{ entry.name }}<span v-if="alias">{{ alias }}</span></strong
          >
          <InkIcon name="caret-right" />
        </span>
        <span class="status">{{ entry.text }}</span>
        <small v-if="!brief && names.length && (bond || cast.length > 2)">
          {{ bond?.label || '交集' }} · {{ (bond?.names || names).join('、') }}
        </small>
      </button>
    </div>
    <button v-if="preview || (brief && cast.length > 2)" class="all" :aria-expanded="all" @click="all = !all">
      {{ all ? '收起人物' : '全部人物' }}<InkIcon :name="all ? 'caret-up' : 'caret-down'" />
    </button>
  </section>
</template>

<style scoped>
.ensemble {
  margin: 12px 0 18px;
}
.row {
  gap: 6px;
  min-height: 46px;
}
h3 {
  margin: 0;
  font: 720 20px/1.45 var(--book-type);
}
h3 small {
  display: inline;
  font: 400 13px/1.4 var(--font-interface);
  color: var(--text-secondary);
  margin-inline-start: 9px;
}
.chart {
  gap: 6px;
  min-height: 48px;
  font-size: 14px;
  padding: 0;
}
.chart svg:first-child {
  width: 19px;
  height: 19px;
}
.chart svg:last-child,
.role svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--text-secondary);
}
.cast {
  display: grid;
  gap: 10px 20px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.all {
  padding: 0;
  min-height: 48px;
  color: var(--text-secondary);
  font-size: 14px;
  gap: 6px;
}
.all svg {
  width: 15px;
  height: 15px;
}
.solo {
  grid-template-columns: minmax(0, 1fr);
}

.role {
  flex-direction: column;
  justify-content: flex-start;
  align-items: stretch;
  text-align: left;
  padding: 13px 0 6px;
  border-top: 1px solid var(--hairline-soft);
  overflow-wrap: anywhere;
  white-space: normal;
  min-width: 0;
}
.role .row {
  min-height: 28px;
  justify-content: space-between;
}
.role strong {
  min-width: 0;
  font: 700 19px/1.45 var(--book-type);
}
.role strong span {
  color: var(--text-secondary);
  font: 400 13px/1.45 var(--font-sans);
  margin-inline-start: 8px;
}
.status {
  margin-top: 6px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  color: var(--text-secondary);
  font: 15px/1.7 var(--prose);
}
.role small {
  margin-top: auto;
  font-size: 12px;
  padding-top: 10px;
}
@media (max-width: 350px) {
  .cast {
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
  }
}
</style>
