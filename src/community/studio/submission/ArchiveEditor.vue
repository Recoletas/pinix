<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { ref, computed } from 'vue'
import { roles } from '../../../../community/content.mjs'
import { notice } from '../../shell/runtime/navigation'
const props = defineProps({ draft: Object, mapSrc: String })
const edit = ref(null)
const index = ref(-1)
const person = computed(() => props.draft.objects.filter((o) => o.kind === 'person'))
const fact = ref(false)
function start(asFact, item, i = -1) {
  index.value = i
  fact.value = asFact
  edit.value = item
    ? JSON.parse(JSON.stringify(item))
    : asFact
      ? { id: crypto.randomUUID(), subject: props.draft.objects[0].id, text: '', object: '', knownBy: [], at: '' }
      : {
          id: crypto.randomUUID(),
          kind: 'person',
          name: '',
          text: '',
          visual: '',
          at: '',
          aliases: [],
          related: [],
          reveals: [],
        }
}
function pin(e) {
  const box = e.currentTarget.getBoundingClientRect()
  const axis = (v) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10
  edit.value.x = axis((e.clientX - box.left) / box.width)
  edit.value.y = axis((e.clientY - box.top) / box.height)
}
function save() {
  const source = fact.value ? props.draft.facts : props.draft.objects
  const e = edit.value
  if (!fact.value && e.kind !== 'place') {
    delete e.x
    delete e.y
    delete e.pinFact
  }
  if (e.x === '') delete e.x
  if (e.y === '') delete e.y
  if ((e.x === undefined) !== (e.y === undefined)) {
    notice('请同时填写横向和纵向坐标')
    return
  }
  if (index.value < 0) source.push(e)
  else source[index.value] = e
  edit.value = null
}
function remove() {
  const d = props.draft,
    id = edit.value.id
  if (fact.value) {
    d.facts.splice(index.value, 1)
    d.objects.forEach((o) => {
      if (o.pinFact === id) delete o.pinFact
    })
  } else {
    if (d.facts.some((f) => f.subject === id || f.object === id || f.knownBy.includes(id))) {
      notice('请先移除引用这份档案的事实。')
      return
    }
    d.objects.splice(index.value, 1)
    d.characters = d.characters.filter((item) => item !== id)
    d.related = d.related.filter((item) => item !== id)
    for (const o of d.objects) o.related = o.related.filter((i) => i !== id)
  }
  edit.value = null
}
const objectName = (id) => props.draft.objects.find((o) => o.id === id)?.name
</script>
<template>
  <form v-if="edit" class="stack" @submit.prevent="save">
    <template v-if="fact">
      <label
        >关于<select v-model="edit.subject">
          <option v-for="o in draft.objects" :value="o.id" :key="o.id">{{ o.name }}</option>
        </select></label
      >
      <label
        >关联<select v-model="edit.object">
          <option value="">无</option>
          <option v-for="o in draft.objects" :value="o.id" :key="o.id">{{ o.name }}</option>
        </select></label
      >
    </template>
    <template v-else>
      <div class="pair">
        <input required placeholder="名称" v-model.trim="edit.name" maxlength="100" /><select
          v-model="edit.kind"
          aria-label="类型"
        >
          <option v-for="(r, k) in roles" :value="k" :key="k">{{ r }}</option>
        </select>
      </div>
      <label
        >别名<input
          :value="edit.aliases.join('，')"
          @change="
            edit.aliases = $event.target.value
              .split(/[，,]/)
              .map((t) => t.trim())
              .filter(Boolean)
          "
      /></label>
    </template>
    <textarea
      v-model="edit.text"
      :maxlength="fact ? 4000 : 30000"
      required
      :placeholder="fact ? '公开事实' : '初次登场时可以公开的介绍'"
    ></textarea>
    <textarea
      v-if="!fact && ['person', 'place'].includes(edit.kind)"
      v-model.trim="edit.visual"
      maxlength="600"
      :placeholder="
        edit.kind === 'place'
          ? '作者确认的建筑外观与环境视觉特征（供跨插图保持一致，可选）'
          : '作者确认的人物外貌、服饰与固定视觉特征（供跨插图保持一致，可选）'
      "
    ></textarea>
    <label
      >何时可见<select v-model="edit.at">
        <option value="">发布即公开</option>
        <option v-for="(c, i) in draft.chapters" :value="c.id" :key="c.id">
          读完 {{ c.title || '第 ' + (i + 1) + ' 章' }}
        </option>
      </select></label
    >
    <template v-if="fact">
      <small>此时知道这件事的人</small>
      <label v-for="p in person" :key="p.id" class="row"
        >{{ p.name }}<input type="checkbox" v-model="edit.knownBy" :value="p.id"
      /></label>
    </template>
    <template v-else>
      <template v-if="edit.kind === 'place'">
        <template v-if="mapSrc">
          <small>点图标记地点，坐标随图片一起缩放。</small>
          <button type="button" aria-label="在地图上标记地点" class="pin-picker" @click="pin">
            <img :src="mapSrc" alt="公开底图" />
            <span
              v-if="Number.isFinite(edit.x) && Number.isFinite(edit.y)"
              :style="{ left: edit.x + '%', top: edit.y + '%' }"
            ></span>
          </button>
          <button
            v-if="Number.isFinite(edit.x)"
            class="quiet"
            type="button"
            @click="
              () => {
                delete edit.x
                delete edit.y
                delete edit.pinFact
              }
            "
          >
            清除标记
          </button>
        </template>
        <div v-if="!mapSrc" class="pair">
          <input
            v-model.number="edit.x"
            type="number"
            min="0"
            max="100"
            step="any"
            placeholder="横向位置 %"
          /><input v-model.number="edit.y" type="number" min="0" max="100" step="any" placeholder="纵向位置 %" />
        </div>
        <label v-if="draft.facts.length && Number.isFinite(edit.x)"
          >地图位置的揭示事实<select v-model="edit.pinFact">
            <option value="">同时公开</option>
            <option v-for="f in draft.facts" :key="f.id" :value="f.id">{{ f.text }}</option>
          </select></label
        >
      </template>
      <details v-if="draft.objects.some((o) => o.id !== edit.id)">
        <summary>公开关联</summary>
        <small>双方档案首次可见时显示。需要随情节揭晓的关系请另加事实。</small>
        <label v-for="o in draft.objects.filter((o) => o.id !== edit.id)" :key="o.id" class="row"
          >{{ o.name }}<input type="checkbox" v-model="edit.related" :value="o.id"
        /></label>
      </details>
      <div v-for="(change, i) in edit.reveals" :key="i" class="stack">
        <label
          >新身份<select v-model="change.at">
            <option v-for="(c, j) in draft.chapters" :key="c.id" :value="c.id">
              读完 {{ c.title || '第 ' + (j + 1) + ' 章' }}
            </option>
          </select></label
        >
        <input v-model.trim="change.name" required placeholder="新显示名" /><textarea
          v-model="change.text"
          required
          placeholder="此后显示的介绍"
        ></textarea>
        <button class="quiet" type="button" @click="edit.reveals.splice(i, 1)">移除这次揭示</button>
      </div>
      <button
        class="link"
        type="button"
        @click="edit.reveals.push({ at: draft.chapters.at(-1).id, name: edit.name, text: '' })"
      >
        添加身份揭示
      </button>
    </template>
    <div class="row">
      <button type="button" @click="edit = null">取消</button>
      <button type="button" aria-label="移除" v-if="index >= 0" @click="remove"><InkIcon name="trash" /></button
      ><button class="action">存入草稿</button>
    </div>
  </form>
  <section v-else class="stack">
    <button class="row" v-for="(o, i) in draft.objects" :key="o.id" @click="start(false, o, i)">
      <small>{{ roles[o.kind] }}</small
      >{{ o.name }}<InkIcon name="caret-right" />
    </button>
    <button class="subtle" @click="start(false)"><InkIcon name="plus" />添加公开档案</button>
    <button class="row" v-for="(f, i) in draft.facts" :key="f.id" @click="start(true, f, i)">
      <small>{{ objectName(f.subject) }}</small
      >{{ f.text }}<InkIcon name="caret-right" />
    </button>
    <button class="subtle" v-if="draft.objects.length" @click="start(true)"><InkIcon name="plus" />添加事实与关系</button>
  </section>
</template>
<style scoped>
.pin-picker {
  display: block;
  position: relative;
  width: 100%;
  padding: 0;
  min-height: 0;
  cursor: crosshair;
}
.pin-picker img {
  width: 100%;
  border-radius: var(--control-radius);
}
.pin-picker span {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 16px;
  height: 16px;
  background: var(--accent);
  border: 2px solid white;
  box-shadow: 0 1px 5px #0004;
  border-radius: 50%;
}
summary {
  min-height: 44px;
  line-height: 44px;
}
details label {
  padding-block: 10px;
}
</style>
