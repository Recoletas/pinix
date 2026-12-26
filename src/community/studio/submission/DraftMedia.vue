<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { ref, onMounted } from 'vue'
import PictureAnchor from '../art/PictureAnchor.vue'
import { placePicture } from '@pinax/core/contracts/communityPictures'
const draft = defineModel('draft', { type: Object, required: true })
const props = defineProps({
  spotlight: String,
  images: Object,
  studio: Object,
  allowed: Boolean,
  uploading: Boolean,
  picturePositions: Map,
  objects: Array,
  chapter: Object,
  insertion: Number,
})
defineEmits(['upload', 'close', 'studio'])
const target = ref()
onMounted(() => {
  if (props.spotlight) target.value?.scrollIntoView({ block: 'start' })
})
function clear(key) {
  draft.value[key] = ''
  if (key === 'map') {
    draft.value.mapAt = ''
    for (const o of draft.value.objects) {
      delete o.x
      delete o.y
      delete o.pinFact
    }
  }
}
function move(i, direction) {
  const rows = draft.value.images
  rows.splice(i + direction, 0, rows.splice(i, 1)[0])
}
</script>
<template>
  <section class="stack">
    <div v-if="allowed" class="row studio">
      <button v-if="studio.tasks.drawing" class="quiet" @click="$emit('studio', 'draw')">试画</button>
      <button v-if="studio.tasks.vision" class="quiet" @click="$emit('studio', 'compare')">对照原文</button>
      <button v-if="studio.error" @click="studio.refresh">重新连接</button>
      <button v-if="studio.pending.length || studio.busy" class="quiet" @click="$emit('studio', 'results')">
        {{ studio.busy ? '生成中…' : '候选 · ' + studio.pending.length }}
      </button>
      <small v-else-if="studio.tasks.drawing === null && studio.tasks.vision === null"
        >当前可手动配图。</small
      >
    </div>
    <template v-if="draft.kind === 'world'">
      <div v-for="key in ['cover', 'map']" :key="key" class="row">
        <span class="spacer">{{ key === 'map' ? '公开地图底图' : '世界题图' }}</span>
        <img v-if="draft[key]" :src="images[draft[key]]" width="60" alt="" />
        <label class="subtle"
          >{{ draft[key] ? '更换' : '选择图片'
          }}<input
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            :disabled="uploading"
            @change="$emit('upload', $event, key)"
        /></label>
        <button v-if="draft[key]" :aria-label="key === 'map' ? '移除地图' : '移除题图'" @click="clear(key)">
          <InkIcon name="x" />
        </button>
      </div>
      <label v-if="draft.map"
        >地图公开时间<select v-model="draft.mapAt">
          <option value="">首次进入</option>
          <option v-for="c in draft.chapters" :value="c.id" :key="c.id">
            读完 {{ c.title || draft.title }}
          </option>
        </select></label
      >
    </template>
    <div
      class="stack picture"
      :ref="
        (el) => {
          if (m.id === spotlight) target = el
        }
      "
      v-for="(m, i) in draft.images"
      :key="m.placement"
    >
      <img :src="images[m.id]" alt="插画预览" />
      <div class="row studio" v-if="allowed && (studio.tasks.vision || studio.tasks.drawing?.reference)">
        <button v-if="studio.tasks.vision" class="quiet" @click="$emit('studio', 'compare', m)">
          对照原文
        </button>
        <button v-if="studio.tasks.drawing?.reference" class="quiet" @click="$emit('studio', 'draw', m)">
          参考这张图试画
        </button>
      </div>
      <div class="row" v-if="draft.images.length > 1">
        <small>第 {{ i + 1 }} 张</small>
        <button :disabled="!i" class="quiet" @click="move(i, -1)">前移</button>
        <button :disabled="i === draft.images.length - 1" class="quiet" @click="move(i, 1)">后移</button>
      </div>
      <div class="row">
        <input v-model="m.caption" maxlength="300" placeholder="图注" /><button
          aria-label="移除图片"
          @click="
            () => {
              draft.images.splice(i, 1)
              if (draft.cover === m.id) draft.cover = ''
            }
          "
        >
          <InkIcon name="x" />
        </button>
      </div>
      <label
        >排版<select v-model="m.chapter" @change="placePicture(m, [], null)">
          <option value="">首页与卷首</option>
          <option v-for="(c, j) in draft.chapters" :value="c.id" :key="c.id">第 {{ j + 1 }} 章</option>
        </select></label
      >
      <PictureAnchor
        v-if="m.chapter"
        v-model="draft.images[i]"
        :lines="picturePositions.get(m.chapter) || []"
      />
      <details v-if="objects.length || m.links.length">
        <summary>
          {{ m.links.length ? '已关联 ' + m.links.length + ' 份档案' : '关联人物、地点或事件' }}
        </summary>
        <div class="choices">
          <label v-for="obj in objects" :key="obj.id">
            <input
              type="checkbox"
              v-model="m.links"
              :value="obj.id"
              :disabled="m.links.length >= 8 && !m.links.includes(obj.id)"
              @change="
                () => {
                  if (!m.links.length) m.conceal = false
                }
              "
            />
            {{ obj.name }}
          </label>
          <button
            v-if="m.links.some((id) => !objects.some((o) => o.id === id))"
            @click="Object.assign(m, { links: [], conceal: false })"
          >
            清除失效关联
          </button>
        </div>
        <label v-if="m.links.length"
          ><input type="checkbox" v-model="m.conceal" />等关联档案全部解锁再显示图片</label
        >
      </details>
      <label
        >可见范围<select v-model="m.at">
          <option value="">立即公开</option>
          <option v-for="(c, j) in draft.chapters" :value="c.id" :key="c.id">读完第 {{ j + 1 }} 章</option>
        </select></label
      >
      <label><input type="checkbox" v-model="m.reference" />允许二创在 AI 辅助时参考此图</label>
    </div>
    <small v-if="insertion != null"
      >下一张插在「{{ picturePositions.get(chapter.id)?.[insertion]?.slice(0, 54) }}」之后</small
    >
    <label class="subtle"
      ><InkIcon name="plus" />{{ uploading ? '上传中…' : '添加配图'
      }}<input
        type="file"
        multiple
        hidden
        accept="image/png,image/jpeg,image/webp"
        :disabled="uploading"
        @change="$emit('upload', $event, 'images')"
    /></label>
    <button @click="$emit('close')">完成</button>
  </section>
</template>
<style scoped>
.studio {
  flex-wrap: wrap;
  gap: 4px 18px;
  justify-content: flex-start;
}
.studio button {
  font-size: 14px;
  color: var(--text-primary);
  padding: 0;
}
.picture {
  border-top: 1px solid var(--hairline-soft);
  padding-top: 16px;
}
.picture img {
  max-height: 38vh;
  object-fit: contain;
  background: var(--surface-workbench-muted);
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
}
.choices label {
  padding: 9px 0;
}
</style>
