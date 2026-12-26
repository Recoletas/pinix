<script setup>
import { computed, ref } from 'vue'
import { imageUrl } from '../shell/runtime/scope'
import { galleryRows } from './worldScene'
import ReaderGallery from '../reading/public/ReaderGallery.vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ book: Object, archive: Object, filter: String, featured: String })
const emit = defineEmits(['origin', 'map', 'clear', 'pick','comic'])
const preview = ref()
const failed = ref(new Set())
const entry = computed(() => props.archive.objects.find((o) => o.id === props.filter))
const page=computed(()=>props.archive.comic)
const panel=computed(()=>page.value?.panels.find(p=>!entry.value||p.links.includes(entry.value.id)))
const images = computed(() =>
  props.archive.pictures
    .filter((p) => !entry.value || p.links.includes(entry.value.id))
    .map((p, i) => {
      const places = props.archive.objects.filter((o) => p.links.includes(o.id) && o.kind === 'place')
      const pins = places.filter((o) => props.archive.map && Number.isFinite(o.x))
      return {
        ...p,
        src: imageUrl(p.url),
        index: i,
        places,
        place: pins.find((o) => o.id === props.filter) || pins[0],
      }
    }),
)
const rows = computed(() => {
  const list = images.value
  if (props.featured == null || !list.length) return galleryRows(list)
  return galleryRows([list.find((p) => p.placement === props.featured) || list[0]])
})
const title = (id) => props.book.chapters?.find((c) => c.id === id)?.title
function inspect(img) {
  if (failed.value.has(img.placement)) failed.value.delete(img.placement)
  else preview.value.zoom(img.index)
}
function go(img) {
  emit('origin', img.chapter, img.after)
}
defineExpose({
  back() {
    if (!preview.value?.preview) return false
    preview.value.preview = false
    return true
  },
})
</script>
<template>
  <section class="album" aria-label="相关插图">
    <button v-if="entry && featured == null" class="filter" @click="$emit('clear')">{{ entry.name }}<InkIcon name="x" /></button>
    <section v-for="row in rows" :key="row.items[0].placement">
      <div v-if="row.starts && rows.length > 1" class="row group">
        <h3>{{ title(row.chapter) }}</h3>
      </div>
      <div class="plates">
        <figure v-for="pic of row.items" :key="pic.placement" :style="{ flex: pic.width / pic.height || 1 }">
          <button
            class="picture"
            :aria-label="(failed.has(pic.placement) ? '重新加载' : '放大') + (pic.caption || '插图')"
            @click="inspect(pic)"
          >
            <span v-if="failed.has(pic.placement)"><InkIcon name="arrow-clockwise" /> 重新加载</span>
            <img
              v-else
              :src="row.items.length === 1 ? pic.src : imageUrl(pic.thumbnail)"
              :width="pic.width"
              :height="pic.height"
              alt=""
              :loading="featured == null && pic.index ? 'lazy' : 'eager'"
              @error="failed.add(pic.placement)"
            />
          </button>
          <figcaption>
            <h3 v-if="pic.caption">{{ pic.caption }}</h3>
            <small v-if="row.items.length === 1">{{ book.credit || book.author }}</small>
          </figcaption>
          <div class="destinations">
            <button @click="go(pic)">
              <span
                >{{ title(pic.chapter) || '原作'
                }}{{ pic.after == null ? '' : ' · 第 ' + (pic.after + 1) + ' 段' }}</span
              >
              <InkIcon name="arrow-right" />
            </button>
            <div v-if="pic.places.length" class="places">
              <button
                v-for="o in pic.places"
                :key="o.id"
                @click="$emit(archive.map && Number.isFinite(o.x) ? 'map' : 'pick', o.id)"
              >
                <InkIcon name="map-pin" v-if="archive.map && Number.isFinite(o.x)" />{{ o.name }}
              </button>
            </div>
          </div>
          <p v-if="pic.quote && row.items.length === 1">{{ pic.quote }}</p>
        </figure>
      </div>
    </section>
    <button v-if="panel" class="comic" @click="emit('comic',filter)" :aria-label="'漫画 · '+page.title">
      <img :src="imageUrl(panel.url)" :style="{'object-position':panel.crop}" alt="" loading="lazy" />
      <span><strong>{{page.title}}</strong><small>漫画 · {{page.panels.length}} 格</small></span>
      <InkIcon name="arrow-right"/>
    </button>
    <ReaderGallery
      ref="preview"
      archive
      :row="book"
      :pictures="images"
      @return="(_, img) => go(img)"
      @map="$emit('map', $event.place.id)"
    />
  </section>
</template>
<style scoped>
.album button.comic {display:flex;gap:14px;align-items:center;text-align:left;min-height:48px;font-size:16px;color:var(--text-primary);width:100%;border-top:1px solid var(--hairline-soft);margin-top:18px;padding-top:20px}
.comic img {width:40%;aspect-ratio:2.02;object-fit:cover;border-radius:3px}
.comic small {display:block;margin-top:4px;font-size:13px;color:var(--text-secondary)}
.comic svg:last-child{margin-left:auto}
.album {
  padding-block: 16px 22px;
}
.album button {
  padding-inline: 0;
  font-size: 14px;
}
.album svg {
  width: 16px;
  height: 16px;
}
.filter {
  margin-top: -10px;
  margin-bottom: 4px;
}
.group {
  margin-block: 16px 12px;
}
.plates {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 18px;
}
.plates figure {
  min-width: 0;
}
.picture {
  width: 100%;
  background: var(--surface-workbench-muted);
}
.picture img {
  width: 100%;
  height: auto;
  max-height: 58dvh;
  object-fit: contain;
}
figcaption {
  display: flex;
  gap: 8px;
  margin-block: 12px 8px;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
}
figcaption h3 {
  font: 700 20px/1.45 var(--book-type);
}
.plates figure:not(:only-child) h3 {
  font-size: 16px;
}
.album p {
  line-height: 1.9;
  font-family: var(--prose);
}
.destinations,
.places {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0 18px;
}
.destinations {
  justify-content: space-between;
  margin-bottom: 8px;
}
.destinations button:first-child,
.places button {
  font-size: 13px;
  text-align: left;
  color: var(--text-secondary);
}
</style>
