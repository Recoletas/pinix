<script setup>
import Cover from './Cover.vue'
const props = defineProps({ title: { type: String, default: '' }, source: String, compact: Boolean })
// Keep the same typesetting when a title moves between shelves.
function binding() {
  const letters = Array.from(props.title)
  const value = letters.reduce((n, c) => (31 * n + c.codePointAt(0)) >>> 0, 0)
  return ['paper', 'ink', 'spine'][value % 3]
}
</script>

<template>
  <span class="jacket" aria-hidden="true">
    <span class="type" :class="binding()"
      ><b v-if="compact" class="initial">{{ Array.from(title)[0] }}</b>
      <b v-else :class="{ short: title.length <= 4, pair: title.length <= 2, long: title.length > 12 }">{{ title }}</b></span
    >
    <Cover :source="source" loading="lazy" />
  </span>
</template>
<style scoped>
.jacket {
  display: block;
  position: relative;
  width: 100%;
  aspect-ratio: 5 / 7;
  container-type: inline-size;
  overflow: hidden;
  border-radius: 5px 8px 8px 5px;
  background: var(--bg-secondary);
  box-shadow:
    0 1px 2px #17151121,
    1px 4px 8px -4px #17151138;
}
.type,
.jacket img,
.jacket::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.type {
  --cloth: #eee6d9;
  --print: #36291f;
  display: grid;
  justify-items: center;
  padding: 21% 8% 7% 11%;
  color: var(--print);
  background: linear-gradient(115deg, #fff5, transparent 87%), var(--cloth);
}
.type::before {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: 51%;
  background: currentColor;
  mask: url('./ridge.svg') bottom / 100% 100% no-repeat;
}
.type::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 5%;
  width: 1px;
  background: #0001;
  box-shadow: 1px 0 #ffffff52;
}
.type b {
  position: relative;
  z-index: 1;
  align-self: start;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-align: center;
  text-wrap: balance;
  line-break: strict;
  font: 730 16.8cqw/1.27 var(--book-type);
}
.type b.long { font-size: 12.8cqw; -webkit-line-clamp: 5; }
.type b.short { font-size: 19.4cqw; letter-spacing: .03em; margin-top: 5cqw; }
.type b.pair { font-size: 27cqw; margin-top: 9cqw; }
.type.ink { --cloth: #f0f0eb; --print: #242a30; }
.type.spine { --cloth: #dce3e9; --print: #1f2e42; }
.type.spine::before { transform: scaleX(-1); }
.jacket img {
  object-fit: cover;
}
.type b.initial {
  font-size: 37cqw;
  margin-top: 5cqw;
}
.jacket img[data-print='winter.webp'] {
  object-position: 26% center;
}
.jacket img[data-print='horse-rain.webp'] {
  object-position: 39% center;
}
.jacket img[data-print='mending-window.webp'] {
  object-position: 67% center;
}
.jacket:has(img) .type {
  visibility: hidden;
}
.jacket::after {
  content: '';
  box-shadow:
    inset 0 0 0 1px #0001,
    inset 0 0 0 0.5px #ffffff30;
  border-radius: inherit;
  background: linear-gradient(90deg, #0001, #fff2 2%, #0001 4%, transparent 7%);
}
</style>
