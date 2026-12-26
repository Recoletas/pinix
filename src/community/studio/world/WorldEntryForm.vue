<script setup>
import { computed, reactive, ref } from 'vue'
import { types } from '../../../services/writing/manuscriptWorld'
import { namesOf } from '../../../services/writing/worldPassages'
import InkIcon from '../../shell/ui/InkIcon.vue'
import './worldLookup.css'

const props = defineProps({
  world: Object,
  current: Object,
  seed: String,
  type: String,
  origin: Object,
  busy: Boolean,
})
const emit = defineEmits(['save'])
const entry = props.current
const form = reactive({
  id: entry?.id,
  type: entry?.type || props.type || '',
  name: entry?.name || props.seed || '',
  aliases: entry
    ? namesOf(entry)
        .filter((n) => n !== entry.name)
        .join('、')
    : '',
  notes: entry?.author_notes || props.origin?.value.content || '',
  questions: entry?.open_questions || '',
  appearance: entry?.appearance || '',
})
const filter = ref('')
const candidates = computed(() => props.world.entries.filter((o) => o.id !== form.id))
const choices = computed(() => candidates.value.filter(o =>
  !filter.value.trim() || namesOf(o).some(n => n.toLowerCase().includes(filter.value.trim().toLowerCase()))
))
const linked = ref(candidates.value.filter((o) => entry?.links?.includes(o.id)).map((o) => o.id))
const homonyms = computed(() =>
  props.world.entries.filter((e) => e.id !== form.id && namesOf(e).includes(form.name.trim())),
)
function submit() {
  emit('save', { ...form, aliases: form.aliases.split(/[、,，\n]/u) })
}
</script>
<template>
  <form class="entry-form" @submit.prevent="submit">
    <input class="entry-name" required maxlength="120" aria-label="设定名称" placeholder="名称" v-model="form.name" />
    <div v-if="!current" class="types" role="group" aria-label="选择类型">
      <button
        type="button"
        v-for="(label, key) in types"
        :key="key"
        :aria-pressed="form.type === key"
        @click="form.type = key"
      >
        {{ label }}
      </button>
    </div>
    <textarea
        class="entry-body"
        rows="4"
        placeholder="作者私注，只有自己能看"
        aria-label="作者私注"
        v-model="form.notes"
      ></textarea>
      <details :open="!!(current && (current.aliases?.length || current.appearance || current.open_questions))">
        <summary>
          {{ ['character', 'location'].includes(form.type) ? '别名、外观与待定问题' : '别名与待定问题' }}
          <InkIcon name="caret-down" />
        </summary>
        <label>别名<input placeholder="多个名字用顿号隔开" v-model="form.aliases" /></label>
        <label v-if="['character', 'location'].includes(form.type)">外观
          <textarea rows="2" maxlength="500" v-model="form.appearance" placeholder="试画时可选用" />
        </label>
        <label>待定问题<textarea rows="2" v-model="form.questions" placeholder="还有什么没想好？" /></label>
      </details>
    <details v-if="candidates.length">
      <summary>关联设定{{ linked.length ? ' · ' + linked.length : '' }} <InkIcon name="caret-down" /></summary>
      <input v-if="candidates.length > 5" type="search" v-model="filter" placeholder="查找名称、别名" />
      <div class="peers">
        <label v-for="o of choices" :key="o.id">
          <input type="checkbox" :value="o.id" v-model="linked" @change="form.links = linked" />
          <span>{{ o.name }}<small>{{ o.author_notes || o.content || o.open_questions }}</small></span>
          <small>{{ types[o.type] }}</small>
        </label>
        <small v-if="!choices.length">没有匹配的设定</small>
      </div>
    </details>
    <small v-if="homonyms.length">另有 {{ homonyms.length }} 张同名卡片，保存后各自独立。</small>
    <button class="action" :disabled="busy || !form.type || !form.name.trim()">
      {{
        current
          ? '保存'
          : homonyms.length
            ? '另建同名卡片'
            : origin
              ? '收为设定'
              : world.ctx
                ? '建卡'
                : '新建'
      }}
    </button>
  </form>
</template>
<style scoped>
.entry-form {
  display: grid;
  gap: 8px;
}
.entry-form :is(.entry-name, .entry-body) {
  padding: 4px 0;
  background: transparent;
  border: 0;
  border-radius: 0;
  caret-color: var(--text-primary);
  resize: none;
}
.entry-form .entry-name {
  font: 680 24px/1.4 var(--book-type);
}
.entry-form .entry-body {
  font: 17px/1.85 var(--prose);
  padding-top: 10px;
  max-height: 32dvh;
  min-height: 88px;
  field-sizing: content;
}
.types, summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  color: var(--text-secondary);
  min-height: 48px;
}
.types {
  border-bottom: 1px solid var(--hairline-soft);
  margin-inline: -7px;
  flex-wrap: wrap;
}
.types button {
  padding: 0;
  min-width: 48px;
  min-height: 48px;
  position: relative;
}
.types button[aria-pressed="true"] {
  color: var(--text-primary);
  font-weight: 650;
}
.types button[aria-pressed="true"]::after {
  content: '';
  background: currentColor;
  width: 20px;
  height: 2px;
  position: absolute;
  bottom: 0;
}
details {
  border-top: 1px solid var(--hairline-soft);
  margin-bottom: 10px;
}
summary {
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker { display: none; }
summary svg { width: 16px; transition: transform 160ms var(--ease-paper); }
details[open] svg { transform: rotate(180deg); }
details label { display: block; margin-bottom: 12px; font-size: 14px; }
details :is(input, textarea) { display: block; font-size: 16px; }
.peers {
  max-height: 32dvh;
  overflow: auto;
  overscroll-behavior: contain;
}
.peers label {
  display: flex;
  align-items: center;
  min-height: 48px;
  font-size: 16px;
  gap: 12px;
  margin: 0;
}
.peers input {
  width: 18px;
  height: 18px;
  padding: 0;
  accent-color: var(--text-primary);
}
.peers span { flex: 1; min-width: 0; }
.peers span small { max-width: 100%; }
.peers label > small { flex: none; }
.peers small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.entry-form .action { min-height: 48px; }
</style>
