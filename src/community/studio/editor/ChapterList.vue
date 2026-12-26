<script setup>
import { computed } from 'vue'
import { chapterLabel } from '../public/locations'
import LastLine from './LastLine.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ book: Object, stopped: String, image: String })
defineEmits(['open', 'image-error'])
const contents = computed(() =>
  props.book.rows.map((item, i) => ({
    item,
    ...chapterLabel(item.title, i + 1),
    current: item.key === props.book.last?.key,
  })),
)
</script>

<template>
  <ol class="chapters">
    <li v-for="{ item, ordinal, name, current } in contents" :key="item.key">
      <button
        :class="{ continue: current }"
        :aria-current="current ? 'location' : undefined"
        :aria-label="current ? '继续写，' + item.title : item.title"
        @click="$emit('open', item)"
      >
        <span class="heading">
          <span v-if="ordinal" class="ordinal">{{ ordinal }}</span>
          <strong>{{ name }}</strong>
          <small>{{ item.count.toLocaleString() }} 字</small>
        </span>
        <template v-if="current">
          <img v-if="image" :src="image" alt="" @error="$emit('image-error')" />
          <LastLine v-if="stopped" class="at-caret" :text="stopped" />
          <span class="resume-link"
            >{{ item.count ? '继续写' : '开始写' }}<InkIcon name="arrow-right"
          /></span>
        </template>
        <small v-else-if="item.opening" class="opening">{{ item.opening }}</small>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.chapters {
  list-style: none;
  margin: 0;
  padding: 0;
}
.chapters li + li {
  border-top: 1px solid var(--hairline-soft);
}
.chapters button {
  width: 100%;
  display: block;
  padding: 18px 0;
  text-align: left;
  font-variant-numeric: tabular-nums;
}
.heading {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.heading strong {
  flex: 1;
  min-width: 0;
  font-size: 16px;
  font-weight: 550;
}
.heading small {
  font-size: 12px;
  flex-shrink: 0;
}
.ordinal {
  font: 520 18px/1.3 var(--book-type);
  color: var(--text-secondary);
}
.opening {
  margin-top: 5px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chapters .continue {
  padding: 25px 0 22px;
}
.continue strong {
  font: 730 23px/1.4 var(--book-type);
}
.continue .ordinal {
  font-size: 22px;
}
.continue img {
  display: block;
  width: 100%;
  height: clamp(92px, 31vw, 152px);
  margin-top: 14px;
  border-radius: 6px;
  object-fit: cover;
}
.at-caret {
  display: block;
  margin-top: 15px;
  font: 460 17px/1.84 var(--prose);
  line-break: strict;
  text-spacing-trim: trim-start;
}
.resume-link {
  display: inline-flex;
  align-items: center;
  margin-top: 17px;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
}
.resume-link svg {
  width: 18px;
  height: 18px;
}
</style>
