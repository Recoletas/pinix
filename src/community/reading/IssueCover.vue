<script setup>
import ShelfButton from '../shell/ui/ShelfButton.vue'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { Swipe, SwipeItem } from 'vant'
import { menu } from '../shell/runtime/navigation'
import { temporary, imageUrl } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import InkIcon from '../shell/ui/InkIcon.vue'
import Cover from '../shell/ui/Cover.vue'
import BookCover from '../shell/ui/BookCover.vue'

const props = defineProps({ cards: Array, bound: Boolean })
const swiper = ref()
const container = ref()
const current = ref(0)
const lead = computed(() => props.cards[current.value])
const multiple = computed(() => props.cards.length > 1)
const visible = ref(false)
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const paused = ref(reduce.matches)
const motion = ref(!reduce.matches)
function onMotion() {
  motion.value = !reduce.matches
  if (!motion.value) paused.value = true
}
const observer = new IntersectionObserver(([entry]) => {
  visible.value = entry.isIntersecting
})
onMounted(() => {
  observer.observe(container.value)
  reduce.addEventListener('change', onMotion)
})
onBeforeUnmount(() => {
  observer.disconnect()
  reduce.removeEventListener('change', onMotion)
})
function move(index) {
  paused.value = true
  swiper.value.swipeTo(index)
}
function artwork(image) {
  if (image && props.bound && !options.pure)
    return { '--wash': 'url(' + JSON.stringify(new URL(imageUrl(image), document.baseURI).href) + ')' }
}
</script>

<template>
  <article class="lead" ref="container" aria-label="本批主推" :class="{ bound }"
    @keydown.left.prevent="move((current + cards.length - 1) % cards.length)"
    @keydown.right.prevent="move((current + 1) % cards.length)">
    <Swipe ref="swiper" :show-indicators="false" :duration="motion ? 360 : 0" :touchable="multiple"
      :autoplay="visible && !paused ? 7000 : 0" @change="current = $event" @drag-start="paused = true">
      <SwipeItem v-for="({work, link, action, image, byline, quote}, i) in cards" :key="work.id"
        :inert="i !== current" :aria-hidden="i !== current">
        <router-link class="feature-main" :to="link"
          :aria-label="action + '《' + work.title + '》'" :style="artwork(image)"
          @focus="paused = true">
          <BookCover v-if="bound" :title="work.title" :source="image" />
          <Cover v-else :source="image" loading="eager" />
          <div class="intro">
            <small>{{ byline }}</small>
            <h1>{{ work.title }}</h1>
            <p v-if="quote">{{ quote }}</p>
            <span><InkIcon name="book-open" />{{ action }}</span>
          </div>
        </router-link>
      </SwipeItem>
    </Swipe>
    <div class="controls" v-if="!temporary" @focusin="paused = true">
      <ShelfButton :work="lead.work" />
      <button :aria-label="'更多关于《' + lead.work.title + '》'" @click="menu(lead.work)">
        <InkIcon name="dots-three" />
      </button>
    </div>
    <div class="pages" v-if="multiple">
      <button v-for="({work}, i) in cards" :key="work.id" :aria-current="i === current ? 'true' : undefined"
        :aria-label="'第' + (i + 1) + '本，' + work.title" @click="move(i)"><i /></button>
      <button v-if="motion" class="play" :aria-label="paused ? '开始轮播' : '暂停轮播'" @click="paused = !paused">
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path :d="paused ? 'M4 2 14 8 4 14Z' : 'M4 3H6.5V13H4ZM9.5 3H12V13H9.5Z'" />
        </svg>
      </button>
    </div>
  </article>
</template>

<style scoped>
.lead {
  --foot: 11px;
  position: relative;
  margin-inline: calc(-1 * var(--gutter));
  background: #1e2229;
  color: #fff;
}
.feature-main {
  display: flex;
  align-items: end;
  position: relative;
  isolation: isolate;
  height: calc(clamp(335px, 88vw, 398px) + var(--safe-top));
  padding: calc(70px + var(--safe-top)) var(--gutter) 74px;
  overflow: hidden;
  color: inherit;
  background: #202631;
}
.feature-main > img, .feature-main::after, .bound .feature-main::before {
  position: absolute;
  inset: 0;
  margin: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 0;
}
.feature-main > img[data-print='winter.webp'] { object-position: 14% center; }
.feature-main::after {
  content: '';
  background: linear-gradient(#080f1cba, transparent 31%, #080c1370 51%, #0c0e16e3 85%),
    linear-gradient(82deg, #0d13217a, transparent);
}
.bound .feature-main {
  --height: clamp(134px, 35vw, 168px);
  height: calc(var(--safe-top) + 122px + var(--height));
  padding-top: calc(67px + var(--safe-top));
  padding-bottom: 55px;
  align-items: center;
  gap: 16px;
}
.bound .feature-main::before {
  content: '';
  background: var(--wash) center 36% / cover;
  filter: blur(24px) saturate(.76);
  transform: scale(1.3);
}
.bound .feature-main::after {
  background: linear-gradient(98deg, #10141ed9, #15192338),
    linear-gradient(#12131ba3, #0b0c1030 44%, #090e19b8);
}
.bound .jacket {
  width: 26%;
  max-width: calc(var(--height) * .74);
  order: 1;
  flex: none;
  box-shadow: 0 1px 3px #0004, 0 8px 17px #0005;
}
.bound .jacket :deep(img) { width: 100%; height: 100%; margin: 0; border-radius: 0; }
.intro {
  flex: 1;
  min-width: 0;
  text-shadow: 0 1px 4px #1114;
}
.intro small {
  display: block;
  color: inherit;
  opacity: .86;
  font: 13px/1.55 var(--font-interface);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.intro h1, .intro p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  line-break: strict;
  overflow-wrap: anywhere;
}
.intro h1 {
  font: 760 clamp(27px, 8.7vw, 40px)/1.32 var(--book-type);
  margin: 5px 0;
  text-wrap: balance;
}
.intro p {
  font: 480 clamp(15px, 4vw, 18px)/1.68 var(--prose);
  opacity: .95;
  -webkit-line-clamp: 3;
}
.bound h1 { font-size: clamp(19px, 5.65vw, 29px); }
.bound p { font-size: clamp(14px, 3.8vw, 17px); line-height: 1.55; -webkit-line-clamp: 2; }
.intro > span, .controls, .pages {
  position: absolute;
  bottom: var(--foot);
  display: flex;
  align-items: center;
  height: 44px;
}
.intro > span {
  left: var(--gutter);
  gap: 8px;
  font: 600 14px/1 var(--font-interface);
  text-shadow: none;
  background: #fff;
  color: #131314;
  height: 38px;
  margin-bottom: 3px;
  padding: 0 16px;
  border-radius: 24px;
}
.intro svg { width: 17px; height: 17px; }
.controls { left: calc(var(--gutter) + 112px); }
.pages { right: calc(var(--gutter) - 8px); }
.controls button, .pages button { color: inherit; padding: 0; min-width: 0; min-height: 44px; }
.controls button { width: 40px; }
.controls svg { width: 22px; height: 22px; }
.pages button { width: 25px; }
.pages i {
  width: 6px;
  height: 6px;
  border-radius: 4px;
  background: #ffffff65;
  transition: width 220ms, background 220ms;
}
.pages [aria-current] i { width: 21px; background: white; }
.pages .play { width: 32px; opacity: .86; }
.play svg { width: 16px; height: 16px; }
@media (max-width: 359px) {
  .bound .feature-main { gap: 12px; }
  .intro > span { padding-inline: 12px; font-size: 13px; }
  .controls { left: calc(var(--gutter) + 98px); }
  .pages button { width: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  .pages i { transition: none; }
}
</style>
