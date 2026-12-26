<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { startReading } from './readingChannels'
import Cover from '../../shell/ui/Cover.vue'
import { circleLink } from '../../../../community/fandoms.mjs'
import { options } from '../../shell/runtime/theme'
import { readLink, reacted, card } from '../../shell/runtime/scope'
import { react } from '../../shell/runtime/actions'
import { menu } from '../../shell/runtime/navigation'
import { authorship, kinds } from '../../../../community/content.mjs'
const props = defineProps({
  item: { type: Object, required: true },
  inside: Boolean,
  mini: Boolean,
  reading: Boolean,
  updates: Boolean,
})
const router = useRouter()
const target = computed(() =>
  props.reading
    ? startReading(props.item).link
    : props.item.kind === 'world' && !props.item.fandoms?.length
      ? '/world/' + props.item.id
      : readLink(props.item),
)
const label = computed(() => {
  const item = props.item
  if (item.featured) return '作者精选'
  if (item.sample) return '试读'
  if (item.kind === 'world' && item.fandoms?.length) return item.complete ? '同人' : '连载同人'
  return kinds[item.kind]
})
const isArt = computed(() => ['comic', 'illustration'].includes(props.item.kind))
</script>
<template>
  <article class="feature" :class="{ mini, catalog: reading, art: isArt }">
    <div class="meta" v-if="!mini">
      <template v-if="!inside && item.fandoms?.length">
        <template v-for="(n, index) in item.fandoms" :key="n">
          <span v-if="index" aria-hidden="true">×</span
          ><router-link class="domain" :to="circleLink(n)">{{ n }}</router-link>
        </template>
      </template>
      <router-link
        v-else-if="!inside && item.world !== item.id"
        class="domain"
        :to="'/world/' + item.world"
        >{{ item.worldTitle }}</router-link
      >
      <span v-if="!inside && (item.world !== item.id || item.fandoms?.length)">·</span>
      <router-link :to="'/profile/' + item.authorId">{{ item.author }}</router-link>
      <span class="spacer"></span>
      <span v-if="updates" class="date">{{
        new Date(item.date).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
      }}</span>
      <span v-else-if="!inside && item.reason" class="reason">{{
        item.reason
      }}</span>
      <span v-else class="light">{{ label }}</span>
      <span v-if="item.ai !== 'human'" class="by-ai">{{ authorship[item.ai] }}</span>
    </div>
    <router-link class="feature-main" :to="target">
      <Cover v-if="isArt" :source="item.thumbnail || item.cover" loading="lazy" />
      <h2>{{ item.title }}</h2>
      <blockquote v-if="item.quotation && !mini && item.kind !== 'recommendation'">
        {{ item.quotation }}
      </blockquote>
      <p v-if="!isArt || options.pure" class="excerpt">{{ item.excerpt }}</p>
      <p v-else-if="item.excerpt" class="art-note">{{ item.excerpt }}</p>
      <Cover v-if="item.kind === 'analysis'" :source="item.thumbnail || item.cover" loading="lazy" />
      <p v-if="item.recommend && card(item.recommend)" class="reference">
        {{ item.recommendation?.author || card(item.recommend).author }} ·
        {{ item.recommendation?.title || card(item.recommend).title }}
      </p>
    </router-link>
    <router-link v-if="item.answer && !mini" class="answer" :to="readLink(item.answer)">
      <span class="meta"
        >{{ item.answer.author }} · {{ item.answer.title }}
        <span v-if="item.answer.ai !== 'human'" class="by-ai">{{ authorship[item.answer.ai] }}</span></span
      >
      <span class="excerpt">{{ item.answer.excerpt }}</span>
    </router-link>
    <div class="meta" v-if="mini">
      {{ item.author }} · {{ label }}
      <span v-if="item.ai !== 'human'">{{ authorship[item.ai] }}</span>
    </div>
    <div v-else-if="reading" class="book-info row">
      <small
        >{{ item.kind === 'world' && item.fandoms?.length ? '同人' : kinds[item.kind] }} ·
        {{ item.complete ? '完结' : '连载中'
        }}<template v-if="item.words"> · {{ item.words.toLocaleString() }} 字</template></small
      ><button aria-label="更多" @click="menu(item)"><InkIcon name="dots-three" /></button>
    </div>
    <footer v-else>
      <button aria-label="喜欢" :aria-pressed="reacted('like', item.id)" @click="react('like', item.id)">
        <InkIcon :name="reacted('like', item.id)?'heart-fill':'heart'" />{{ item.likes || '喜欢' }}
      </button>
      <button aria-label="讨论" @click="router.push({ ...readLink(item), query: { discuss: 1 } })">
        <InkIcon name="chat" />{{ item.comments || '讨论' }}
      </button>
      <button aria-label="收藏" :aria-pressed="reacted('save', item.id)" @click="react('save', item.id)">
        <InkIcon :name="reacted('save', item.id)?'bookmark-fill':'bookmark'" />{{ item.saves || '收藏' }}
      </button>
      <button aria-label="更多" @click="menu(item)"><InkIcon name="dots-three" /></button>
    </footer>
  </article>
</template>
<style scoped>
.catalog .excerpt {
  -webkit-line-clamp: 2;
}
.book-info button {
  color: var(--text-secondary);
  margin-right: -10px;
}
blockquote,
.answer {
  display: block;
  border-left: 2px solid var(--border);
  margin: 12px 0;
  padding-left: 12px;
}
blockquote {
  color: var(--text-secondary);
  font: 14px/1.8 var(--font-body);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.answer .excerpt {
  -webkit-line-clamp: 3;
  margin-top: 5px;
}
.reason {
  color: var(--accent);
  font-size: 12px;
}
</style>
