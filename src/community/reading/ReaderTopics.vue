<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { data, following, preview, readLink } from '../shell/runtime/scope'
import { follow, send } from '../shell/runtime/actions'
import { fromProgress } from '../shell/runtime/positions'
import { isCentral, parts } from '../../../community/discovery.mjs'
import { authorship } from '../../../community/content.mjs'
import { fandomKey } from '../../../community/fandoms.mjs'

const props = defineProps({ kind: { type: String, required: true } })
const router = useRouter(),
  route = useRoute()
const filter = ref(''),
  cameo = computed({
    get: () => route.query.cameo === '1',
    set: (enabled) => router.replace({ query: { ...route.query, cameo: enabled ? '1' : undefined } }),
  })
const group = computed(() => ({ 人物: 'person', 关系: 'relationship', 主题: 'theme' })[props.kind])
const topics = computed(() => {
  const byId = new Map()
  for (const w of data.value.feed) {
    for (const e of w.entities || []) {
      if (e.kind !== group.value || (!cameo.value && !isCentral(e))) continue
      if (!byId.has(e.id)) byId.set(e.id, { ...e, works: [], circles: new Set() })
      const topic = byId.get(e.id)
      topic.works.push({ work: w, role: e.role })
      if (e.kind === 'person') topic.circles.add(e.fandom || w.worldTitle)
      if (e.kind === 'relationship')
        for (const p of w.entities.filter((p) => e.participants.includes(p.id)))
          topic.circles.add(p.fandom || w.worldTitle)
    }
  }
  return [...byId.values()].sort((a, b) => b.works.length - a.works.length)
})
const filtered = computed(() =>
  topics.value.filter((e) => fandomKey([e.name, ...e.circles].join(' ')).includes(fandomKey(filter.value))),
)
const chosen = computed(() => topics.value.find((e) => e.id === route.query.topic))
function locate(topic) {
  const query = { tab: props.kind, topic: topic?.id, cameo: route.query.cameo }
  if (topic) router.push({ query })
  else router.replace({ query })
}
async function block() {
  const topic = chosen.value
  const ok = await showConfirmDialog({
    title: '屏蔽「' + topic.name + '」？',
    message: '关联的作品将从阅读、搜索和书架中隐藏。可在偏好中恢复。',
    confirmButtonText: '屏蔽',
  }).then(
    () => true,
    () => false,
  )
  if (ok && (await send('/block', { id: topic.id, type: 'entity', active: true }, '已屏蔽'))) locate()
}
</script>
<template>
  <section class="section topics">
    <template v-if="chosen">
      <div class="row">
        <button @click="locate()" class="quiet"><InkIcon name="caret-left" />所有{{ kind }}</button>
        <span class="spacer" />
        <template v-if="!preview">
          <button class="quiet" @click="block" :aria-label="'屏蔽' + chosen.name"><InkIcon name="eye-slash" /></button>
          <button
            class="subtle"
            @click="follow('entity', chosen.id)"
            :aria-pressed="following('entity', chosen.id)"
          >
            {{ following('entity', chosen.id) ? '已关注' : '关注' }}
          </button>
        </template>
      </div>
      <h1>{{ chosen.name }}</h1>
      <small>{{ [...chosen.circles, chosen.works.length + ' 篇'].join(' · ') }}</small>
      <router-link
        v-for="{ work, role } in chosen.works"
        class="piece"
        :key="work.id"
        :to="{ ...readLink(work, fromProgress(work)), state: { viaFollow: following('entity', chosen.id) } }"
      >
        <small
          >{{ work.author }}<template v-if="work.ai !== 'human'"> · {{ authorship[work.ai] }}</template
          ><template v-if="role && kind === '人物'"> · {{ parts[role] }}</template></small
        >
        <h2>{{ work.title }}</h2>
        <p>{{ work.excerpt }}</p>
      </router-link>
    </template>
    <template v-else>
      <label class="searchbox"
        ><InkIcon name="magnifying-glass" /><input type="search" :aria-label="'找' + kind" v-model="filter" :placeholder="'找' + kind"
      /></label>
      <label v-if="kind !== '主题'" class="include quiet"
        ><input type="checkbox" v-model="cameo" /> 包括短暂出场</label
      >
      <button class="row listing" v-for="item in filtered" :key="item.id" @click="locate(item)">
        <span class="spacer"
          >{{ item.name }}<small v-if="item.circles.size">{{ [...item.circles].join(' × ') }}</small></span
        >
        <small>{{ item.works.length }} 篇</small><InkIcon name="caret-right" />
      </button>
      <p class="empty" v-if="!filtered.length">暂无匹配的{{ kind }}</p>
    </template>
  </section>
</template>
<style scoped>
.topics h1 {
  font-size: 22px;
  margin: 16px 0 4px;
}
.include {
  display: flex;
  gap: 7px;
  min-height: 44px;
  align-items: center;
}
.topics .listing {
  padding: 14px 0;
  text-align: left;
}
.topics .piece {
  display: block;
  border-top: 1px solid var(--hairline-soft);
  margin-top: 20px;
  padding-top: 20px;
}
.piece h2 {
  margin: 4px 0 9px;
}
.piece p {
  font: 16px/1.85 var(--font-body);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
