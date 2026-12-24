<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trapFocusWithin, useTransientLayer } from '../../composables/useTransientLayer'
import { useThemeStore } from '../../stores/themeStore'
import { duplicateComicPage, groupStandaloneComicPages, moveComicSequencePage, renameComicPage } from '../../services/media/comicPageManagement'

const props = defineProps({ open: Boolean, pageId: { type: String, default: '' }, projectId: { type: String, default: '' }, pages: { type: Array, default: () => [] } })
const emit = defineEmits(['update:open', 'saved'])
const themeStore = useThemeStore()
const dialog = ref(null)
const titleInput = ref(null)
const title = ref('')
const error = ref('')
const notice = ref('')
const page = computed(() => props.pages.find(item => item.id === props.pageId))
const sequence = computed(() => page.value?.sequenceId ? props.pages.filter(item => item.sequenceId === page.value.sequenceId).sort((a, b) => a.pageNumber - b.pageNumber) : [])
const sequenceIndex = computed(() => sequence.value.findIndex(item => item.id === props.pageId))
const standaloneCount = computed(() => props.pages.filter(item => !item.sequenceId).length)
function close() { emit('update:open', false) }
function perform(action, message, closeAfter = false) {
  error.value = ''
  try {
    const saved = action()
    emit('saved', saved?.id || props.pageId)
    notice.value = message
    if (closeAfter) close()
  } catch (failure) { error.value = failure?.message || '页面保存失败，请重试' }
}
function nativeBack(event) { if (props.open && !event.defaultPrevented) { event.preventDefault(); close() } }
watch(() => props.open, open => {
  if (open) { title.value = page.value?.title || ''; error.value = ''; notice.value = '' }
})
useTransientLayer({ id: 'comic-page-manager', isOpen: computed(() => props.open), onClose: close, initialFocus: () => titleInput.value })
onMounted(() => window.addEventListener('pinax:mobile-back', nativeBack))
onBeforeUnmount(() => window.removeEventListener('pinax:mobile-back', nativeBack))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="comic-manager-backdrop" :style="{ zoom: 1 / themeStore.uiZoom }" @click.self="close">
      <section ref="dialog" class="comic-manager" role="dialog" aria-modal="true" aria-label="漫画页面管理" @keydown="trapFocusWithin($event, dialog)">
        <header><strong>页面管理</strong><button type="button" @click="close">关闭</button></header>
        <form @submit.prevent="perform(() => renameComicPage(projectId, pageId, title), '页面名称已保存', true)">
          <label>页面名称<input ref="titleInput" v-model="title" aria-label="页面名称" maxlength="120" /></label>
          <button type="submit" :disabled="!title.trim()">保存名称</button>
        </form>
        <div class="comic-manager__section">
          <button type="button" @click="perform(() => duplicateComicPage(projectId, pageId), '副本已保存', true)">复制这一页</button>
          <p>保留分镜、文字及已有图片引用；进行中的请求不会复制到新页。</p>
        </div>
        <div v-if="sequence.length" class="comic-manager__section">
          <strong>{{ page.sequenceTitle || '漫画序列' }} · 第 {{ sequenceIndex + 1 }} / {{ sequence.length }} 页</strong>
          <div class="comic-manager__order">
            <button type="button" :disabled="sequenceIndex <= 0" @click="perform(() => moveComicSequencePage(projectId, pageId, -1), '阅读顺序已保存')">前移一页</button>
            <button type="button" :disabled="sequenceIndex >= sequence.length - 1" @click="perform(() => moveComicSequencePage(projectId, pageId, 1), '阅读顺序已保存')">后移一页</button>
          </div>
        </div>
        <div v-else class="comic-manager__section">
          <p>当前是独立单页。组成序列后可调整阅读顺序。</p>
          <button v-if="standaloneCount > 1" type="button" @click="perform(() => { groupStandaloneComicPages(projectId, '漫画序列'); return null }, '本书单页已组成序列，可以排序')">将本书 {{ standaloneCount }} 张单页组成序列</button>
        </div>
        <p v-if="error" class="is-error" role="alert">{{ error }}</p>
        <p v-else-if="notice" role="status">{{ notice }}</p>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.comic-manager-backdrop { position: fixed; inset: 0; z-index: 1900; display: grid; align-items: center; justify-items: center; background: color-mix(in srgb, var(--archive-ink) 45%, transparent); padding: 16px; }
.comic-manager { width: min(460px, 100%); max-height: 100%; overflow: auto; padding: 20px; border-radius: 12px; background: var(--archive-paper-soft, var(--bg-primary)); color: var(--archive-ink, var(--text-primary)); font-size: 14px; box-sizing: border-box; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
button, input { min-height: 44px; box-sizing: border-box; border: 1px solid var(--archive-paper-strong); border-radius: 6px; padding: 8px 12px; background: var(--archive-paper); color: inherit; font: inherit; }
button { cursor: pointer; }
button:disabled { opacity: .4; cursor: default; }
form, label { display: grid; gap: 8px; margin-top: 12px; }
input { min-width: 0; width: 100%; font-size: 16px; }
form button { background: var(--accent); color: var(--accent-text, white); }
.comic-manager__section { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--archive-paper-strong); }
.comic-manager__section > button { width: 100%; }
.comic-manager__order { display: flex; gap: 8px; margin-top: 12px; }
.comic-manager__order > button { flex: 1; }
p { font-size: 13px; line-height: 1.6; color: var(--archive-ink-soft); }
.is-error { color: var(--danger); }
@media (max-width: 980px) { .comic-manager-backdrop { padding-bottom: max(16px, env(safe-area-inset-bottom)); } }
</style>
