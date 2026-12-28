<script setup>
import { computed, ref } from 'vue'
import { chapterLabel } from '../public/locations'
import LastLine from './LastLine.vue'
import BookCover from '../../shell/ui/BookCover.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ book: Object, stopped: Object, image: String })
defineEmits(['open', 'image-error', 'choose'])
const directory = ref()
function locate() {
  directory.value.querySelector('[aria-current]').scrollIntoView({ block: 'center' })
}
const contents = computed(() =>
  props.book.rows.map((item, i) => ({
    item,
    active: item.key === props.book.last?.key,
    ...chapterLabel(item.title, i + 1),
  })),
)
const current = computed(() => contents.value.find(({ active }) => active))
</script>

<template>
  <button class="book-name" aria-label="切换作品" :aria-description="book.title" @click="$emit('choose')">
    <BookCover :title="book.title" />
    <span>
      <span class="book-title">
        <strong :class="{ long: book.title.length > 12 }">{{ book.title }}</strong><InkIcon name="caret-down" />
      </span>
      <small>共 {{ book.rows.length }} 章&#x3000;{{ book.count.toLocaleString() }} 字</small>
    </span>
  </button>

  <button
    v-if="current"
    class="continue"
    :aria-label="(current.item.count ? '继续写，' : '开始写，') + current.item.title"
    @click="$emit('open', current.item)"
  >
    <span class="heading">
      <span v-if="current.number">{{ current.number }}</span>
      <strong>{{ current.name }}</strong>
    </span>
    <img v-if="image" :src="image" alt="" @error="$emit('image-error')" />
    <LastLine v-if="stopped" class="at-caret" v-bind="stopped" />
    <span class="ink-action">{{ current.item.count ? '继续写' : '开始写' }}<InkIcon name="arrow-right" /></span>
  </button>

  <header class="directory">
    <h2>目录</h2>
    <button v-if="contents.length > 5" @click="locate">
      <InkIcon name="bookmark" />定位当前章
    </button>
  </header>
  <ol ref="directory" class="chapters">
    <li v-for="{ item, ordinal, name, active } in contents" :key="item.key">
      <button
        :aria-current="active ? 'location' : undefined"
        :aria-label="item.title"
        @click="$emit('open', item)"
      >
        <span v-if="ordinal" class="ordinal">{{ ordinal }}</span>
        <span class="chapter">
          <strong>{{ name }}<InkIcon v-if="active" name="bookmark-fill" /></strong>
          <small v-if="!active && item.opening">{{ item.opening }}</small>
        </span>
        <small>{{ item.count.toLocaleString() }} 字</small>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.book-name, .continue, .chapters button {
  width: 100%;
  justify-content: start;
  padding-inline: 0;
  text-align: left;
}
.book-name {
  padding-block: 15px;
  display: grid;
  grid-template-columns: clamp(58px, 17vw, 76px) minmax(0, 1fr);
  gap: 18px;
}
.book-title, .heading {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: var(--book-type);
}
.book-title strong, .heading strong {
  font-weight: 730;
  line-height: 1.4;
  letter-spacing: .025em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-wrap: pretty;
}
.book-title { font-size: clamp(22px, 7vw, 29px); }
.book-title strong.long {
  font-size: clamp(18px, 5.35vw, 23px);
  -webkit-line-clamp: 3;
  text-wrap: balance;
}
.book-title svg { width: 15px; flex: none; color: var(--text-secondary); }
.book-name small { margin-top: 7px; font-size: 14px; font-variant-numeric: tabular-nums; }
.continue {
  position: relative;
  isolation: isolate;
  padding-block: 13px 16px;
  display: grid;
  align-items: center;
  column-gap: 12px;
  grid-template-columns: minmax(0, 1fr) auto;
}
.continue::before, .continue::after {
  content: '';
  position: absolute;
  inset: 0 calc(-1 * var(--gutter));
  z-index: -1;
  pointer-events: none;
}
.continue::before {
  background: linear-gradient(115deg,
    color-mix(in srgb, var(--text-primary) 3.8%, var(--surface-workbench)),
    color-mix(in srgb, var(--text-primary) 1%, var(--surface-workbench)));
}
.continue::after {
  opacity: .095;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='132' height='132'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.79' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Cpath filter='url(%23n)' d='M0 0h132v132H0z'/%3E%3C/svg%3E");
}
.heading { font-size: 16px; align-items: baseline; }
.heading span {
  flex-shrink: 0;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 550;
}
.continue img {
  display: block;
  width: 100%;
  height: clamp(86px, 14svh, 140px);
  object-fit: cover;
  margin-top: 12px;
  border-radius: 5px;
}
.continue img, .at-caret { grid-column: 1 / -1; }
.at-caret { margin-top: 7px; }
.continue .ink-action {
  grid-area: 1 / 2;
  min-height: 34px;
  font-size: 14px;
  gap: 6px;
  padding-inline: 14px 12px;
}
.directory {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 11px;
  min-height: 44px;
}
.directory button { font-size: 13px; padding: 0; color: var(--text-secondary); }
.directory svg { width: 15px; }
.directory h2 {
  font: 700 20px/1.4 var(--book-type);
  letter-spacing: .04em;
}
.chapters {
  list-style: none;
  margin: 0;
  padding: 0 0 22px;
}
.chapters li + li { border-top: 1px solid var(--hairline-soft); }
.chapters button {
  align-items: baseline;
  padding-block: 13px;
  font-variant-numeric: tabular-nums;
  gap: 14px;
}
.ordinal {
  font: 530 17px/1.4 var(--book-type);
  color: var(--text-secondary);
  min-width: 1.4em;
}
.chapter { flex: 1; min-width: 0; }
.chapter strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  line-break: strict;
  font: 600 17px/1.5 var(--book-type);
  overflow-wrap: anywhere;
}
.chapter svg { margin-left: 7px; width: 13px; height: 15px; }
.chapter small {
  overflow: hidden;
  margin-top: 4px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
@media (prefers-contrast: more), (forced-colors: active) {
  .continue::after { display: none; }
}
@media (max-height: 520px) {
  .book-name { grid-template-columns: 38px minmax(0, 1fr); padding-block: 8px; gap: 12px; }
  .book-title, .heading { font-size: 18px; }
  .book-name small { margin-top: 0; }
  .continue { padding-block: 8px; }
  .continue img { order: 1; }
  .at-caret { margin-top: 4px; }
}
</style>
