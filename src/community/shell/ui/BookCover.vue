<script setup>
import Cover from './Cover.vue'
const props = defineProps({ title: String, source: String, compact: Boolean })
// Keep the same typesetting when a title moves between shelves.
function binding() {
  const letters = Array.from(props.title || '')
  const value = letters.reduce((n, c) => (31 * n + c.codePointAt(0)) >>> 0, 0)
  return ['paper', 'ink', 'spine'][value % 3]
}
</script>

<template>
  <span class="jacket" aria-hidden="true">
    <span class="type" :class="binding()"
      ><b v-if="compact" class="initial">{{ Array.from(title || '')[0] }}</b>
      <b v-else :class="{ vertical: /^\p{Script=Han}{2,6}$/u.test(title) }">{{ title }}</b></span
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
  border-radius: 2px 4px 4px 2px;
  background: var(--bg-secondary);
  box-shadow:
    0 1px 2px #17151112,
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
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14% 12% 11% 14%;
  background: color-mix(in srgb, var(--text-primary) 7%, var(--surface-workbench));
  color: var(--text-primary);
}
.type::after {
  content: '';
  width: 25%;
  border-top: 1px solid;
  opacity: 0.6;
}
.type b {
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  font: 600 14cqw/1.42 var(--book-type);
  text-wrap: balance;
  line-break: strict;
}
.type b.vertical {
  display: block;
  writing-mode: vertical-rl;
  letter-spacing: 0.1em;
  white-space: nowrap;
  font-size: 16cqw;
  align-self: flex-end;
}
.paper {
  background: linear-gradient(103deg, #e4e1db, #f5f4f0 14%, #edeae4);
  color: #292724;
}
.paper b.vertical {
  padding: 5cqw 1.6cqw;
  border: 1px solid #38332b70;
  line-height: 1.25;
  font-size: 15.5cqw;
  background: #fffcf680;
}
.paper::after {
  width: 10cqw;
  height: 2cqw;
  border-bottom: 1px solid;
}
.type.ink {
  color: #fcf7ec;
  background: linear-gradient(112deg, #303236, #191b1e);
  flex-direction: column-reverse;
  outline: 1px solid color-mix(in srgb, currentColor 40%, transparent);
  outline-offset: -7cqw;
}
.type.ink::after {
  width: 100%;
}
.type.ink b.vertical {
  align-self: flex-start;
}
.type.spine {
  color: #2f2a28;
  background: linear-gradient(103deg, #cbbcb1, #e9ded2);
  padding-left: 19%;
}
.type.spine::before {
  content: '';
  position: absolute;
  left: 11%;
  inset-block: 10%;
  border-left: 1px solid currentColor;
  opacity: 0.43;
}
.type.spine b.vertical {
  align-self: center;
}
.type.spine::after {
  align-self: flex-end;
  width: 12%;
  border-top-width: 3px;
}
.jacket img {
  object-fit: cover;
}
.type b.initial {
  font-size: 44cqw;
  align-self: center;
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
