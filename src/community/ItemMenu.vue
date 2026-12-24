<script setup>
import InkIcon from './InkIcon.vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { isTopic } from '../../community/content.mjs'
import {
  ui,
  data,
  card,
  me,
  follow,
  following,
  reacted,
  react,
  send,
  write,
  signedIn,
  notice,
  api,
} from './state'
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
  if (!await send('/topics/withdraw', { id: item.id, version: item.version }, '讨论已撤回')) return
  close()
  if (router.currentRoute.value.params.id === item.id) router.replace('/world/' + item.world)
}
async function exportWork() {
  if (!signedIn()) return
  try {
    const { saveFile } = await import('./files')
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
      <p v-if="item.reason" class="muted">{{ item.reason }}</p>
      <button
        v-if="me?.id === item.authorId && card(item.id)?.version === item.version"
        @click="write({ edit: item.id })"
      >
        <InkIcon name="note-pencil" />修订作品
      </button>
      <button @click="react('save', item.id)">
        <InkIcon name="bookmark" />{{ reacted('save', item.id) ? '移出书架' : '加入书架' }}
      </button>
      <button v-if="item.id === item.world" @click="follow('world', item.id)">
        <InkIcon name="user-plus" />{{ following('world', item.id) ? '取消关注世界' : '关注世界' }}
      </button>
      <button @click="follow('author', item.authorId)" v-if="item.authorId !== me?.id">
        <InkIcon name="user-plus" />{{ following('author', item.authorId) ? '取消关注' : '关注' }} {{ item.author }}
      </button>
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
      <button v-if="item.policy.export" @click="exportWork"><InkIcon name="download-simple" />导出到 Pinax</button>
      <template v-if="item.authorId !== me?.id">
        <button @click="block('work', item.id)"><InkIcon name="eye-slash" />不看这篇</button>
        <button @click="block('author', item.authorId)" v-if="item.authorId !== me?.id">
          <InkIcon name="prohibit" />屏蔽作者
        </button>
        <button @click="block('world', item.world)"><InkIcon name="prohibit" />屏蔽这个世界</button>
        <button v-for="name in item.fandoms" :key="'fandom:' + name" @click="block('fandom', name)">
          <InkIcon name="eye-slash" />不看「{{ name }}」同人
        </button>
        <button v-for="tag in item.tags" :key="tag" @click="block('tag', tag)">
          <InkIcon name="eye-slash" />不看「{{ tag }}」
        </button>
        <button @click="signedIn() && (mode = 'report')"><InkIcon name="shield-warning" />举报</button>
      </template>
      <button
        v-if="item.authorId === me?.id && isTopic(item) && item.world !== item.id && card(item.id)?.version === item.version"
        @click="mode = 'withdraw'"
      >
        <InkIcon name="eye-slash" />撤回讨论
      </button>
      <button v-if="!me" @click="router.push('/settings')">偏好与账号</button>
    </div>
  </section>
</template>
