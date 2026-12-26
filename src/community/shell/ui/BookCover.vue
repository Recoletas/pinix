<script setup>
import { computed } from 'vue'
import { sampleArt } from '../../../../community/sampleArt.mjs'
import Cover from './Cover.vue'
const props = defineProps({ title: String, source: String })
// Only the unlettered sample illustrations need jacket typography.
const jackets = {
  [sampleArt.tomorrow]: ['ticket', 5],
  [sampleArt.ascension]: ['scale', 4],
  [sampleArt.table]: ['shop', 4],
  [sampleArt.rivers]: ['scroll snow', 3],
  [sampleArt.heroes]: ['scroll ink', 5],
  [sampleArt.spring]: ['scroll peach', 4],
  [sampleArt.lo]: ['scroll insect', 2],
  [sampleArt.cover]: ['clock', 4],
  [sampleArt.horse]: ['rain', 2],
  [sampleArt.window]: ['window', 4],
  [sampleArt.marble]: ['glass', 5],
}
const jacket = computed(() => Object.hasOwn(jackets, props.source) && jackets[props.source])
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
      ><b :class="{ vertical: /^\p{Script=Han}{2,6}$/u.test(title) }">{{ title }}</b></span
    >
    <Cover :source="source" loading="lazy" />
    <span v-if="jacket" class="lettering" :class="jacket[0]">
      <span>{{ title.slice(0, jacket[1]) }}</span>
      <span v-if="title.length > jacket[1]">{{ title.slice(jacket[1]) }}</span>
    </span>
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
.lettering {
  display: none;
  position: absolute;
  inset: 10% 4% auto 6%;
  text-align: center;
  color: #fffbea;
  font: 800 18cqw/1.32 var(--book-type);
  letter-spacing: 0.045em;
  text-shadow:
    0 1px 4px #16171b,
    0 0 9px #080a0d96;
}
img + .lettering,
.lettering span {
  display: block;
}
.lettering.ticket,
.lettering.scale,
.lettering.shop {
  inset: auto 0 0;
  padding: 18% 4% 10%;
  font-size: 16cqw;
  line-height: 1.18;
  text-shadow: 0 1px 3px #1019258c;
  background: linear-gradient(transparent, #101925aa);
}
.lettering.ticket {
  padding-bottom: 16%;
  color: #fff2cb;
}
.lettering.scale {
  padding-bottom: 7%;
  font-size: 18cqw;
}
.scale span + span {
  font-size: 0.83em;
  letter-spacing: 0.31em;
  padding-left: 0.31em;
}
.lettering.shop {
  text-align: left;
  padding: 12% 9%;
  font-size: 17cqw;
  background: linear-gradient(transparent, #240e06bf);
}
.shop span + span {
  margin-left: 24%;
  color: #ffdc9d;
}
.jacket:has(.clock) img {
  object-position: 26% center;
}
.jacket:has(.rain) img {
  object-position: 39% center;
}
.lettering.rain {
  inset: 6% auto auto 9%;
  writing-mode: vertical-rl;
  text-align: left;
  color: #182528;
  font-size: 15.7cqw;
  line-height: 1.06;
  text-shadow: 0 0 3px #fffe;
}
.rain span + span {
  padding-top: 9cqw;
}
.jacket:has(.window) img {
  object-position: 67% center;
  filter: brightness(0.87);
}
.jacket:has(.ink.lettering) img { object-position: 60% center; }
.jacket:has(.insect) img { object-position: 89% center; }
.jacket:has(.scroll)::after {
  background: linear-gradient(90deg, #1d16123d, #fff2cd30 3%, #18080026 5%, transparent 9%);
  content: '';
}
.lettering.scroll {
  inset: 6.5% 8% auto auto;
  color: #27211c;
  writing-mode: vertical-rl;
  font: 670 13cqw/1.2 var(--book-type);
  text-align: start;
  letter-spacing: .085em;
  text-shadow: none;
  background: #faf3df;
  border: 1px solid #fff6e3;
  box-shadow: inset 0 0 0 .7px #725e436e, 0 1px 2px #160f0840;
  padding: 7cqw 4cqw 5cqw;
}
.lettering.scroll::after {
  content: '';
  position: absolute;
  left: 50%;
  top: calc(100% + 4cqw);
  width: 6.4cqw;
  height: 7.5cqw;
  transform: translateX(-50%);
  border: .7px solid #ffe8c1bd;
  background: #8b3024;
}
.lettering.snow span:first-child { font-size: .69em; }
.lettering.peach, .lettering.insect { right: auto; left: 9%; }
.lettering.insect { font-size: 17cqw; }
.lettering.window {
  inset-block: auto 10%;
  font-size: 13.5cqw;
  color: #fff1c7;
}
.window::before {
  content: '';
  display: block;
  width: 4cqw;
  height: 4cqw;
  transform: rotate(45deg);
  margin: 0 auto 5cqw;
  background: currentColor;
}
.jacket:has(.glass) img {
  object-position: 53% center;
}
.glass span:first-child {
  font-size: 12.3cqw;
  letter-spacing: 0.16em;
  padding-bottom: 2cqw;
}
.jacket:has(img) .type {
  visibility: hidden;
}
.jacket::after {
  content: '';
  box-shadow: inset 0 0 0 1px #0001, inset 0 0 0 0.5px #ffffff30;
  border-radius: inherit;
  background: linear-gradient(90deg, #0001, #fff2 2%, #0001 4%, transparent 7%);
}
</style>
