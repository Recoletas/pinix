<script setup>
import { computed } from 'vue'
import { ArrowRight, Bookmark, ChevronRight } from 'lucide-vue-next'
import { features, series } from './issue'
import { resume, save, shelf } from './shelf'

const picks = computed(() =>
  features.map((piece) => {
    const last = shelf.recent[piece.id]
    if (piece.series) {
      const next = series.find((part) => !shelf.recent[part.id]?.done)
      if (!next) return { piece, target: resume(piece.id), action: '重读第一章' }
      const verb = shelf.recent[next.id]?.line ? '继续读' : '读'
      return { piece, target: resume(next.id), action: verb + next.number }
    }
    return {
      piece,
      target: resume(piece.id),
      action: last?.done ? '再读一遍' : last?.line ? '继续读' : '读全文',
    }
  }),
)
</script>

<template>
  <main class="front" aria-label="本期选读">
    <article
      v-for="({ piece, target, action }, i) in picks"
      :key="piece.id"
      :class="['lead', 'serial', 'letter'][i]"
    >
      <router-link :to="target" class="entry">
        <div class="frame"><img :src="piece.cover.src" :alt="piece.cover.alt" /></div>
        <div class="teaser">
          <div class="rubric">
            <span>{{ piece.series ? '原创连载' : piece.world }}</span>
            <span>{{ piece.series ? '节选两章' : piece.form }}</span>
          </div>
          <h2>{{ piece.series || piece.title }}</h2>
          <p v-if="piece.opening" class="opening">{{ piece.opening }}</p>
          <p v-for="(paragraph, index) in piece.extract.split('\n')" :key="index">{{ paragraph }}</p>
        </div>
      </router-link>
      <footer>
        <router-link :to="target" class="start">
          {{ action }}
          <ArrowRight />
        </router-link>
        <span class="credit">{{ piece.author }} · AI 创作</span>
        <button
          class="icon"
          :aria-pressed="shelf.saved.includes(piece.id)"
          :aria-label="'收藏《' + (piece.series || piece.title) + '》'"
          @click="save(piece.id)"
        >
          <Bookmark />
        </button>
      </footer>
    </article>
    <router-link to="/explore" class="more-link">浏览更多故事<ChevronRight /></router-link>
  </main>
</template>
