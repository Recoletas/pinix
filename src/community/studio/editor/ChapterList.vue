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
  <ol class="chapters" :class="{ single: contents.length === 1 }">
    <li v-for="{ item, ordinal, number, name, current } in contents" :key="item.key">
      <button
        :class="{ continue: current }"
        :aria-current="current ? 'location' : undefined"
        :aria-label="current ? (item.count ? '继续写，' : '开始写，') + item.title : item.title"
        @click="$emit('open', item)"
      >
        <span class="heading">
          <span v-if="ordinal" class="ordinal">{{ current ? number : ordinal }}</span>
          <strong :class="{ long: name.length > 9 }">{{ name }}</strong>
          <small v-if="item.count || !current">{{ item.count.toLocaleString() }} 字</small>
        </span>
        <template v-if="current">
          <img v-if="image" :src="image" alt="" @error="$emit('image-error')" />
          <LastLine v-if="stopped" class="at-caret" :text="stopped" />
          <span class="ink-action">{{ item.count ? '继续写' : '开始写' }}<InkIcon name="arrow-right" /></span>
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
  padding: 0 0 18px;
}
.chapters li + li {
  border-top: 1px solid var(--hairline-soft);
}
.chapters button {
  width: 100%;
  display: block;
  padding: 16px 0;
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
  overflow-wrap: anywhere;
  text-wrap: pretty;
  line-height: 1.52;
}
.heading .long {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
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
  padding: 25px 0 26px;
}
.continue .heading {
  align-items: center;
  flex-wrap: wrap;
  gap: 9px 12px;
}
.continue strong {
  flex: 0 1 auto;
  font: 740 26px/1.4 var(--book-type);
  letter-spacing: 0.025em;
}
.continue .ordinal + strong {
  order: 1;
  flex-basis: 100%;
}
.continue .ordinal {
  font: 600 14px/1.5 var(--book-type);
  color: var(--text-secondary);
  letter-spacing: 0.1em;
}
.continue small::before {
  content: '';
  display: inline-block;
  margin-right: 12px;
  width: 28px;
  height: 1px;
  background: var(--text-secondary);
  opacity: 0.38;
  vertical-align: 0.32em;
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
  margin-top: 14px;
  font: 460 17px/1.84 var(--prose);
  line-break: strict;
  text-spacing-trim: trim-start;
  text-wrap: pretty;
}
.continue .ink-action {
  margin-top: 22px;
}
.single .continue {
  padding: clamp(32px, 8svh, 86px) 4px 30px;
}
.single .continue:has(img) {
  padding-top: clamp(18px, 3.6svh, 42px);
}
.single .continue img {
  height: clamp(100px, 23svh, 212px);
  margin-top: 21px;
}
.single .heading {
  row-gap: 12px;
}
.single .heading small {
  font-size: 13px;
}
.single strong {
  font-size: clamp(32px, 9.4vw, 40px);
  letter-spacing: 0.045em;
}
.single strong.long {
  font-size: clamp(24px, 7.2vw, 30px);
}
.single .at-caret {
  --lines: 5;
  white-space: pre-line;
  margin-top: 26px;
  font-size: clamp(17px, 4.85vw, 20px);
  line-height: 1.88;
  letter-spacing: 0.012em;
}
.single img + .at-caret {
  --lines: 3;
  margin-top: 16px;
}
.single .ink-action {
  margin-top: 34px;
  min-height: 48px;
  padding-inline: 24px 19px;
  gap: 16px;
}
@media (max-height: 520px) {
  .chapters .continue {
    padding: 12px 0;
  }
  .continue .at-caret {
    margin-top: 10px;
    font-size: 16px;
    line-height: 1.72;
  }
  .continue .heading strong {
    font-size: 22px;
  }
  .continue .ink-action {
    margin-top: 14px;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .chapters .continue {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 14px;
  }
  .continue .ink-action {
    grid-area: 1 / 2;
    margin-top: 0;
  }
  .continue .heading {
    row-gap: 3px;
  }
  .continue .at-caret,
  .continue img {
    grid-column: 1 / -1;
  }
  .continue img {
    order: 1;
  }
}
</style>
