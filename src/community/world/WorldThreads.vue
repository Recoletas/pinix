<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { card, preview, readLink } from '../shell/runtime/scope'
import { menu, notice } from '../shell/runtime/navigation'
import { storyWorld, startReading } from '../reading/public/readingChannels'
import { readChapter } from '../shell/runtime/reading'
import { lastVisit, visitTopic } from '../social/public/topicVisits'
import { sourceOf } from './worldScene'
import InkIcon from '../shell/ui/InkIcon.vue'
import Comments from '../social/public/Comments.vue'

const props = defineProps({ items: Array, book: Object, brief: Boolean })
const focused = ref(false)
const conversation = shallowRef(null)
const loading = ref('')
const selected = ref(''),
  resume = ref('')
watch(
  () => props.items,
  (items) => {
    if (!items.some((t) => t.featured)) focused.value = false
  },
)
const rows = computed(() =>
  props.items
    .filter((item) => !focused.value || item.featured)
    .map((item) => {
      const work = props.book || card(item.parent?.id || item.world)
      const excerpt = item.excerpt?.startsWith(item.title)
        ? item.excerpt.slice(item.title.length).trimStart()
        : item.excerpt
      return { item, work, excerpt, source: sourceOf(item, work) }
    }),
)
watch(rows, () => {
  if (selected.value && !rows.value.some((row) => row.item.version === selected.value)) close()
})
function close() {
  selected.value = ''
  conversation.value = null
}
async function open(item) {
  const key = (selected.value = loading.value = item.version)
  try {
    const visit = lastVisit(item)
    const part =
      item.chapters.find((c) => c.id === (item.chapter || visit?.chapter || item.replyChapter)) ||
      item.chapters[0]
    const row = await readChapter(item.id, part.id, key)
    if (selected.value !== key) return
    if (conversation.value?.version !== key) {
      const replies = row.comments.filter((c) => !c.folded && c.paragraph == null)
      const previous = replies.findIndex((c) => c.id === visit?.comment)
      resume.value = previous < 0 ? '' : (replies[previous + 1] || replies[previous]).id
      visitTopic(item, visit?.comment, row.chapter)
    }
    conversation.value = row
  } catch (error) {
    if (selected.value === key) notice(error.message)
  } finally {
    if (loading.value === key) loading.value = ''
  }
}
function date(value) {
  return new Date(value).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}
defineExpose({
  get opened() {
    return !!conversation.value
  },
})
</script>
<template>
  <div class="topics">
    <div v-if="!brief" class="row controls">
      <slot />
      <button v-if="items.some((item) => item.featured)" :aria-pressed="focused" @click="focused = !focused">
        <InkIcon v-if="focused" name="check" />精华
      </button>
    </div>
    <article v-for="{ item, work, source, excerpt } of rows" :key="item.version">
      <div v-if="(!book && work) || (source && !brief)" class="topic-source">
        <router-link
          v-if="!book && work"
          class="work"
          :to="storyWorld(work) ? '/world/' + work.id : startReading(work).link"
          >{{ work.title }}</router-link
        >
        <router-link v-if="source && !brief" class="origin" :to="source.link">{{ source.text }}</router-link>
      </div>
      <router-link :to="readLink(item)" class="subject" @click="visitTopic(item)">
        <h3>{{ item.title }}</h3>
        <p v-if="excerpt">{{ excerpt }}</p>
      </router-link>
      <div class="byline">
        <router-link class="author" :to="'/profile/' + item.authorId">{{ item.author }}</router-link>
        <router-link v-if="brief && source" class="origin" :to="source.link">{{ source.text }}</router-link>
        <small v-if="!brief && item.lastReply">{{ date(item.lastReply) }} 回复</small>
        <div class="reply-tools" v-if="!brief && !preview">
          <button aria-label="查看回复" :disabled="loading === item.version" @click="open(item)">
            <InkIcon name="chat-text" />回复
          </button>
          <button aria-label="更多讨论操作" @click="menu(item)"><InkIcon name="dots-three" /></button>
        </div>
      </div>
    </article>
    <Comments
      v-if="conversation"
      :subject="conversation.title"
      :row="conversation"
      :paragraph="null"
      :focus-comment="resume"
      :show="!!selected"
      @position="
        (id) =>
          visitTopic(items.find((i) => i.version === selected) || conversation, id, conversation.chapter)
      "
      @reload="open(conversation)"
      @close="selected = ''"
      @closed="!selected && close()"
    />
  </div>
</template>
<style scoped>
.controls:empty {
  display: none;
}
.controls {
  justify-content: flex-start;
  gap: 18px;
}
.controls button {
  font-size: 14px;
}
.controls svg,
.byline svg {
  width: 17px;
  height: 17px;
}
article {
  padding: 18px 0 12px;
}
article + article {
  border-top: 6px solid var(--paper-fold);
}
.subject {
  display: block;
  padding-block: 3px 6px;
}
.subject h3,
.subject p {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.subject h3 {
  font: 660 18px/1.55 var(--book-type);
}
.subject p {
  margin: 6px 0;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.72;
}
.byline,
.topic-source {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--text-secondary);
}
.topic-source {
  flex-wrap: wrap;
  row-gap: 0;
  margin-top: -10px;
}
.topic-source a {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.byline a,
.topic-source a {
  min-height: 44px;
  display: flex;
  align-items: center;
}
.byline .author {
  min-width: 0;
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 44px;
}
.byline small,
.reply-tools {
  flex: none;
}
.reply-tools {
  display: flex;
  margin-left: auto;
  margin-right: -10px;
}
.reply-tools button {
  padding-inline: 7px;
}
.reply-tools svg {
  flex: none;
}
.origin {
  color: var(--text-primary);
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-color: var(--hairline);
}
.work {
  font-weight: 550;
}
</style>
