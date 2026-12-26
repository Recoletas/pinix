<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import { fandomKey, matchesFandom } from '../../../../community/fandoms.mjs'
import { directory, blockedCircle, circleTerms } from '../../world/public/fandomDirectory'
const names = defineModel({ type: Array, default: () => [] })
defineProps({ inherited: { type: Array, default: () => [] }, required: Boolean })
const term = ref(''),
  choosing = ref(false)
const selected = (name) => names.value.some((n) => fandomKey(n) === fandomKey(name))
const candidate = computed(() => circleTerms(term.value).filter((name) => !selected(name)))
const blocked = computed(() => candidate.value.some(blockedCircle))
const full = computed(() => names.value.length + candidate.value.length > 8)
const suggestions = computed(() =>
  directory.value.filter((c) => !selected(c.name) && matchesFandom(c.name, term.value)).slice(0, 8),
)
function add(values) {
  if (!values.length || blocked.value || names.value.length + values.length > 8) return
  names.value = [...names.value, ...values]
  term.value = ''
  choosing.value = false
}
</script>
<template>
  <div class="circle-picker">
    <button class="row" type="button" @click="choosing = !choosing" :aria-expanded="choosing">
      <span>所属同人圈</span><small>{{ names.length ? '添加联动 IP' : '可选，支持多部作品' }}</small
      ><InkIcon name="plus" />
    </button>
    <div class="selection" v-if="names.length">
      <button
        v-for="name in names"
        :key="name"
        :disabled="inherited.includes(name) || (required && names.length === 1)"
        type="button"
        @click="names = names.filter((n) => n !== name)"
      >
        {{ name }}<InkIcon name="x" v-if="!inherited.includes(name) && (!required || names.length > 1)" />
      </button>
    </div>
    <template v-if="choosing">
      <label class="searchbox"
        ><InkIcon name="magnifying-glass" /><input
          type="search"
          v-model.trim="term"
          aria-label="搜索或填写 IP"
          placeholder="原作名或别名，多部用逗号分隔"
          maxlength="256"
          @keydown.enter.prevent="!$event.isComposing && add(candidate)"
      /></label>
      <small v-if="names.length >= 8">已选满 8 个同人圈</small>
      <small v-else-if="full">一篇作品最多关联 8 个同人圈</small>
      <small v-else-if="blocked">已屏蔽这个同人圈</small>
      <div v-else class="selection">
        <button type="button" v-for="c in suggestions" :key="c.name" @click="add([c.name])">
          {{ c.name }}
        </button>
        <button
          v-if="
            candidate.length && (candidate.length > 1 || !suggestions.some((c) => c.name === candidate[0]))
          "
          type="button"
          @click="add(candidate)"
        >
          <InkIcon name="plus" />{{ candidate.join(' × ') }}
        </button>
      </div>
    </template>
  </div>
</template>
<style scoped>
.circle-picker > .row {
  width: 100%;
  justify-content: flex-start;
}
.circle-picker > .row small {
  margin-left: auto;
}
.selection {
  display: flex;
  flex-wrap: wrap;
  column-gap: 18px;
}
.selection button {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: 14px;
  color: var(--accent);
  text-align: left;
}
.selection svg {
  width: 14px;
}
</style>
