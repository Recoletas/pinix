<script setup>
import { computed } from 'vue'
const draft = defineModel({ type: Object, required: true })
const props = defineProps({ references: { type: Object, required: true } })
defineEmits(['close'])
const { origin, context, timeline, cast, locations, actor, toggle, errorContext } = props.references
const originArt = computed(() =>
  context.value?.references.find((p) => p.placement === origin.value?.placement),
)
</script>
<template>
  <section class="stack">
    <p v-if="origin?.placement">起笔插画{{ originArt?.caption ? ' · ' + originArt.caption : '' }}</p>
    <p v-if="origin?.quote" class="excerpt">{{ origin.quote }}</p>
    <small v-if="context">取自 {{ context.author }}《{{ context.title }}》</small>
    <label v-if="timeline.length && !draft.from?.chapter"
      >参考到
      <select
        v-model="draft.at"
        @change="
          () => {
            draft.characters = []
            draft.related = []
          }
        "
      >
        <option value="">已读部分</option>
        <option v-for="c in timeline" :key="c.id" :value="c.id">{{ c.title }}</option>
      </select>
    </label>
    <label v-if="draft.mode === 'alternative'"
      >改变的前提<textarea
        :value="draft.diff.join('\n')"
        @input="draft.diff = $event.target.value.split('\n')"
        placeholder="如果那封信根本没寄出去……"
      ></textarea>
    </label>
    <div v-if="draft.mode === 'viewpoint' && context && !cast.length">
      <small>起笔处还没有公开的人物可选。</small>
      <button class="link" @click="draft.mode = 'free'">改为自己写</button>
    </div>
    <label v-else-if="draft.mode === 'viewpoint'"
      >视角人物<select
        :value="actor"
        @change="draft.characters = $event.target.value ? [$event.target.value] : []"
      >
        <option value="">选择人物</option>
        <option v-for="p in cast" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select></label
    >
    <div v-else-if="cast.length" class="choices">
      <button
        class="subtle"
        v-for="p in cast"
        :key="p.id"
        :aria-pressed="draft.characters.includes(p.id)"
        @click="toggle(p.id, true)"
      >
        {{ p.name }}
      </button>
    </div>
    <div v-if="!actor" class="choices">
      <button
        v-for="p in locations"
        :key="p.id"
        :aria-pressed="draft.related.includes(p.id)"
        @click="toggle(p.id, false)"
      >
        {{ p.name }}
      </button>
    </div>
    <p v-if="errorContext" role="alert">{{ errorContext }}</p>
    <template v-if="context">
      <div v-for="o in context.objects" :key="o.id">
        <strong>{{ o.name }}</strong>
        <p>{{ o.text }}</p>
      </div>
      <h3 v-if="context.facts.length">{{ actor ? '此时已知' : '已公开的事实' }}</h3>
      <p v-for="f in context.facts" :key="f.id">{{ f.text }}</p>
      <small v-if="!context.objects.length">这里还没有可见的档案。</small>
    </template>
    <button class="subtle" @click="$emit('close')">回到正文</button>
  </section>
</template>
<style scoped>
.choices {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.choices [aria-pressed='true'] {
  background: var(--accent-light);
}
</style>
