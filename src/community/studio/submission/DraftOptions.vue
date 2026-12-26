<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { kinds, modes, tagList } from '../../../../community/content.mjs'
import { isVisual } from '../../../../community/fandoms.mjs'
import FandomPicker from './FandomPicker.vue'
const draft = defineModel({ type: Object, required: true })
defineProps({
  context: Object,
  book: Object,
  worlds: Array,
  isOriginal: Boolean,
  isStory: Boolean,
  permitted: Object,
})
defineEmits(['select', 'import', 'close'])
</script>
<template>
  <section class="stack">
    <FandomPicker
      v-model="draft.fandoms"
      :inherited="context?.fandoms || book?.fandoms"
      :required="isVisual(draft.kind) && !draft.world"
    />
    <label v-if="!draft.id && isOriginal && draft.fandoms?.length"
      >作品形式
      <select v-model="draft.kind">
        <option value="world">故事</option>
        <option value="illustration">插画</option>
        <option value="comic">漫画</option>
      </select>
    </label>
    <label v-if="!draft.id && !draft.from?.chapter && !draft.objects.length && !draft.recommend"
      >作品归属
      <select :value="draft.world" @change="$emit('select', $event.target.value)">
        <option value="">{{ draft.fandoms?.length ? '独立投稿' : '新建原创世界' }}</option>
        <option v-for="w in worlds" :key="w.id" :value="w.id">{{ w.title }}</option>
      </select>
    </label>
    <label v-if="!isOriginal && !draft.id && !draft.recommend"
      >体裁<select v-model="draft.kind">
        <option
          v-for="(label, k) in kinds"
          v-show="!['world', 'recommendation'].includes(k)"
          :value="k"
          :disabled="['world', 'recommendation'].includes(k) || (!permitted.fork && k !== 'discussion')"
          :key="k"
        >
          {{ label }}
        </option>
      </select></label
    >
    <label v-if="isStory"
      >起点<select v-model="draft.mode">
        <option v-for="(t, k) in modes" :key="k" :value="k">{{ t }}</option>
      </select></label
    >
    <label v-if="isStory && draft.mode !== 'alternative'"
      >变化的前提<textarea
        :value="draft.diff.join('\n')"
        @input="draft.diff = $event.target.value.split('\n')"
        placeholder="例如，信没有寄出去"
      ></textarea>
    </label>
    <label
      >标签<input
        :value="draft.tags.join('，')"
        :placeholder="draft.fandoms?.length ? '角色、配对、原著向或 AU，用逗号分隔' : '用逗号分隔'"
        @change="draft.tags = tagList($event.target.value)"
    /></label>
    <label>分享的文风卡<input v-model="draft.style" maxlength="500" placeholder="可选，随作品公开" /></label>
    <label>原始素材署名<input v-model="draft.credit" maxlength="250" placeholder="可选" /></label>
    <label v-if="isOriginal" class="subtle"
      ><InkIcon name="file-arrow-up" />导入角色卡或世界书<input
        hidden
        type="file"
        accept=".json,.png"
        @change="$emit('import', $event)"
    /></label>
    <button class="action" @click="$emit('close')">继续写</button>
  </section>
</template>
