<script setup>
import ShelfButton from '../shell/ui/ShelfButton.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { storyWorld } from '../reading/public/readingChannels'
import { isTopic } from '../../../community/content.mjs'
import { ui, notice } from '../shell/runtime/navigation'
import { changeTaste, follow, send, write, signedIn } from '../shell/runtime/actions'
import { preview, temporary, data, card, me, following } from '../shell/runtime/scope'
import { api } from '../shell/runtime/session'
import { observe } from '../reading/public/readingStudy'
const { item } = defineProps({ item: Object })
const router = useRouter()
const mode = ref(''),
  reason = ref(''),
  title = ref('')
const close = () => {
  ui.panel = ''
}
async function block(type, id) {
  if (await send('/block', { type, id, active: true }, '已隐藏，可在偏好里恢复')) close()
}
async function adjust(choice) {
  const { id, version } = item
  if (await changeTaste({ taste: { id, version, choice } }, '已调整推荐，可在偏好里撤销')) {
    observe({ [choice]: 1 })
    close()
  }
}
async function report() {
  if (await send('/report', { id: item.id, reason: reason.value }, '已提交举报')) close()
}
async function add(listId) {
  const remove = !!data.value.lists.find((l) => l.id === listId)?.works.includes(item.id)
  if (
    await send(
      '/lists',
      { id: listId, title: title.value, work: item.id, remove },
      remove ? '已从合集移出' : '已收入合集',
    )
  )
    close()
}
async function feature() {
  if (
    await send('/feature', { id: item.id, version: item.version, active: !item.featured }, '已更新世界精选')
  )
    close()
}
async function withdraw() {
  if (!(await send('/topics/withdraw', { id: item.id, version: item.version }, '讨论已撤回'))) return
  close()
  if (router.currentRoute.value.params.id === item.id) router.replace('/world/' + item.world)
}
async function exportWork() {
  if (!signedIn()) return
  try {
    const { saveFile } = await import('../shell/runtime/files')
    const result = await api('/export/' + item.id + '?version=' + item.version)
    await saveFile(JSON.stringify(result), item.title + '.pinax-work')
    close()
  } catch (e) {
    notice(e.message)
  }
}
</script>
<template>
  <section class="sheet">
    <header>
      <h2>{{ item.title }}</h2>
      <button aria-label="关闭" @click="close"><InkIcon name="x" /></button>
    </header>
    <form v-if="mode === 'report'" class="stack" @submit.prevent="report">
      <label
        >举报原因<textarea
          required
          maxlength="500"
          v-model.trim="reason"
          placeholder="如未标剧透、侵权或人身攻击"
        ></textarea>
      </label>
      <button class="action">提交举报</button>
    </form>
    <div v-else-if="mode === 'withdraw'" class="stack">
      <p>撤回后，作品和相关圈子将不再显示这篇讨论、回复和引用它的分支。此操作无法撤销。</p>
      <button class="action" @click="withdraw">确认撤回</button>
      <button @click="mode = ''">取消</button>
    </div>
    <form v-else-if="mode === 'list'" class="stack" @submit.prevent="add()">
      <button
        type="button"
        class="row"
        v-for="list in data.lists.filter((l) => l.owner === me?.id)"
        :key="list.id"
        @click="add(list.id)"
      >
        {{ list.title }}<small>{{ list.works.includes(item.id) ? '从合集移出' : '加入' }}</small>
      </button>
      <input v-model.trim="title" required maxlength="60" placeholder="公开合集名称" />
      <button class="action">新建合集并收入</button>
    </form>
    <div class="actions" v-else>
      <ShelfButton :work="item" label @click="close" />
      <template v-if="!temporary && card(item.id)?.version === item.version">
        <section v-if="item.reason" class="why">
          <h3>为什么推荐</h3>
          <p class="muted">{{ item.reason }}</p>
        </section>
        <div class="taste" v-if="!data.preferences.paused">
          <button @click="adjust('more')"><InkIcon name="plus" />多看这类</button>
          <button @click="adjust('less')"><InkIcon name="minus" />少看这类</button>
        </div>
        <router-link class="row" to="/settings#taste" @click="close"
          >推荐偏好<InkIcon name="caret-right"
        /></router-link>
      </template>
      <template v-if="!preview">
        <button
          v-if="me?.id === item.authorId && card(item.id)?.version === item.version"
          @click="write({ edit: item.id })"
        >
          <InkIcon name="note-pencil" />修订作品
        </button>
        <button v-if="storyWorld(item)" @click="follow('world', item.id)">
          <InkIcon name="user-plus" />{{ following('world', item.id) ? '取消关注世界' : '关注世界' }}
        </button>
        <button @click="follow('author', item.authorId)" v-if="item.authorId !== me?.id">
          <InkIcon name="user-plus" />{{ following('author', item.authorId) ? '取消关注' : '关注' }}
          {{ item.author }}
        </button>
        <details v-if="item.tags?.length" class="topics">
          <summary>关注标签</summary>
          <button
            v-for="tag in item.tags"
            :key="tag"
            :aria-pressed="following('tag', tag)"
            @click="follow('tag', tag)"
          >
            <InkIcon :name="following('tag', tag) ? 'check' : 'plus'" />{{ tag }}
          </button>
        </details>
        <button @click="signedIn() && (mode = 'list')"><InkIcon name="folder-plus" />收入合集</button>
        <button
          @click="
            write({
              kind: 'recommendation',
              recommend: item.id,
              world: item.world,
              from: { id: item.id, version: item.version, chapter: '', paragraph: null },
            })
          "
        >
          <InkIcon name="paper-plane-right" />写推荐语
        </button>
        <button
          v-if="
            me &&
            card(item.world)?.authorId === me.id &&
            item.id !== item.world &&
            card(item.id)?.version === item.version
          "
          @click="feature"
        >
          <InkIcon name="star" />{{ item.featured ? '移出世界精选' : '加入世界精选' }}
        </button>
        <button v-if="item.policy.export" @click="exportWork">
          <InkIcon name="download-simple" />导出到 Pinax
        </button>
        <template v-if="item.authorId !== me?.id">
          <button @click="block('work', item.id)"><InkIcon name="eye-slash" />不看这篇</button>
          <details class="topics">
            <summary>更多屏蔽选项</summary>
            <button @click="block('author', item.authorId)"><InkIcon name="prohibit" />屏蔽作者</button>
            <button v-if="item.id !== item.world || storyWorld(item)" @click="block('world', item.world)"><InkIcon name="prohibit" />屏蔽这个世界</button>
            <button v-for="name in item.fandoms" :key="'fandom:' + name" @click="block('fandom', name)">
              <InkIcon name="eye-slash" />不看「{{ name }}」同人
            </button>
            <button v-for="tag in item.tags" :key="tag" @click="block('tag', tag)">
              <InkIcon name="eye-slash" />不看「{{ tag }}」
            </button>
          </details>
          <button @click="signedIn() && (mode = 'report')"><InkIcon name="shield-warning" />举报</button>
        </template>
        <button
          v-if="
            item.authorId === me?.id &&
            isTopic(item) &&
            item.world !== item.id &&
            card(item.id)?.version === item.version
          "
          @click="mode = 'withdraw'"
        >
          <InkIcon name="eye-slash" />撤回讨论
        </button>
      </template>
    </div>
  </section>
</template>
<style scoped>
.why h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 620;
}
.actions .muted {
  margin-block: 4px 12px;
  font-size: 14px;
}
.taste {
  display: flex;
  border-bottom: 1px solid var(--hairline-soft);
}
.actions .taste button {
  flex: 1;
  justify-content: center;
}
.actions > a {
  color: var(--text-secondary);
  font-size: 14px;
}
.topics summary {
  cursor: pointer;
  line-height: 48px;
}
.topics button {
  padding-inline: 8px;
  font-size: 14px;
}
.topics svg {
  width: 16px;
  height: 16px;
}
</style>
