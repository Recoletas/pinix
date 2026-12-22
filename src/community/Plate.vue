<script setup>
import { computed, reactive } from 'vue'
import { BookOpen, MapPin, RotateCcw } from 'lucide-vue-next'
import { isSampleArt } from '../../community/sampleArt.mjs'
const props = defineProps({ items: Array, title: String, objects: Array, refresh: Function })
const emit = defineEmits(['open', 'loaded', 'register', 'select'])
const failed = reactive(new Set()),
  busy = reactive(new Set())
const pictures = computed(() =>
  props.items?.map((pic) => ({
    ...pic,
    objects: pic.links.map((id) => props.objects?.find((o) => o.id === id)).filter(Boolean),
  })),
)
function fail(pic) {
  failed.add(pic.placement)
  emit('loaded', { placement: pic.placement, ok: false })
}
async function retry(pic) {
  busy.add(pic.placement)
  try {
    if (isSampleArt(pic.url) || (await props.refresh())) failed.delete(pic.placement)
  } finally {
    busy.delete(pic.placement)
  }
}
</script>
<template>
  <figure
    v-for="picture in pictures"
    :key="picture.placement"
    :ref="(element) => $emit('register', { placement: picture.placement, element })"
  >
    <div
      class="frame"
      :style="picture.width && picture.height ? { aspectRatio: picture.width + '/' + picture.height } : {}"
    >
      <button
        v-if="failed.has(picture.placement)"
        class="retry"
        @click="retry(picture)"
        :disabled="busy.has(picture.placement)"
      >
        <RotateCcw />{{ busy.has(picture.placement) ? '重新加载中' : '图片加载失败，重试' }}
      </button>
      <button
        v-else
        @click="$emit('open', picture.index)"
        :aria-label="'放大' + (picture.caption || title + ' · 插图 ' + (picture.index + 1))"
      >
        <img
          :src="picture.src"
          :width="picture.width"
          :height="picture.height"
          alt=""
          :loading="picture.index ? 'lazy' : 'eager'"
          @load="$emit('loaded', { placement: picture.placement, ok: true })"
          @error="fail(picture)"
        />
      </button>
    </div>
    <figcaption v-if="picture.caption || picture.objects.length">
      <span v-if="picture.caption">{{ picture.caption }}</span>
      <div v-if="picture.objects.length">
        <component
          :is="picture.objects.every((o) => o.kind === 'place') ? MapPin : BookOpen"
          aria-hidden="true"
        />
        <button v-for="o in picture.objects" :key="o.id" @click="$emit('select', o.id)">{{ o.name }}</button>
      </div>
    </figcaption>
  </figure>
</template>
<style scoped>
figure {
  margin: 0 0 1.15em;
}
.frame {
  background: var(--surface-workbench-muted);
  display: grid;
  align-items: center;
  overflow: hidden;
  border-radius: calc(var(--radius-control) * 0.6);
}
.frame button {
  display: block;
  width: 100%;
  padding: 0;
  min-height: 0;
  cursor: zoom-in;
}
.frame .retry {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 72px;
  cursor: pointer;
  color: var(--text-secondary);
  font: 14px var(--font-interface);
}
figure img {
  display: block;
  width: 100%;
  height: auto;
}
figcaption {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0 1em;
  font: 13px/1.65 var(--font-interface);
  color: var(--text-secondary);
  letter-spacing: 0.02em;
  overflow-wrap: anywhere;
}
figcaption span {
  padding-block: 10px;
}
figcaption:has(div) {
  justify-content: space-between;
}
figcaption div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 6px;
}
figcaption button {
  font: inherit;
  color: var(--accent);
  padding-inline: 3px;
  max-width: 100%;
}
figcaption svg {
  width: 15px;
  height: 15px;
}
figure:has(figcaption) {
  margin-bottom: 0.55em;
}
.lead-art figcaption {
  padding-inline: var(--gutter);
}
.lead-art .frame,
.comic .frame {
  border-radius: 0;
}
.comic figure:not(:has(figcaption)) {
  margin: 0;
}
</style>
