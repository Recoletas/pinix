<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { suggestComicShots } from '../../services/media/comicScriptService'
import { Check, X, Sparkles } from 'lucide-vue-next'
import { trapFocusWithin, useTransientLayer } from '../../composables/useTransientLayer'
import { useThemeStore } from '../../stores/themeStore'

const props = defineProps({ open: Boolean, source: Object, error: String })
const emit = defineEmits(['close', 'create'])
const theme = useThemeStore()
const count = ref(2)
const linkSource = ref(false)
const dialog = ref(null)
const choices = [1, 2, 4, 6]
const script = ref(null)
const selected = ref([])
const busy = ref(false)
const notice = ref('')
const target = computed(() => count.value === 6 ? 6 : 4)
const shots = computed(() => script.value?.panels.filter((_, i) => selected.value.includes(i)) || [])
let controller = null
function cancel() {
  controller?.abort()
  controller = null
  busy.value = false
}
function reset() {
  cancel()
  script.value = null
  selected.value = []
  notice.value = ''
}
function close() {
  cancel()
  emit('close')
}
function stop() {
  cancel()
  notice.value = '已停止等待，渠道可能仍在处理。再次生成会发出新请求。'
}
async function suggest() {
  if (busy.value || !linkSource.value || !props.source) return
  const task = new AbortController()
  controller = task
  busy.value = true
  notice.value = ''
  try {
    const page = await suggestComicShots(props.source, count.value, task.signal)
    if (controller !== task) return
    selected.value = target.value === count.value ? page.panels.map((_, index) => index) : []
    script.value = page
  } catch (error) {
    if (controller !== task) return
    if ([401, 403].includes(error?.status) || error?.message?.includes('配置不完整')) {
      notice.value = '请在设置中检查文本模型与授权，或先手动建页。'
    } else if (error?.message?.includes('格式')) {
      notice.value = '分镜格式不完整，未建页。可以重试或手动建页。'
    } else {
      notice.value = '未收到可用的分镜。请检查网络与渠道记录，重试会发出新请求。'
    }
  } finally {
    if (controller === task) {
      controller = null
      busy.value = false
    }
  }
}
function adopt() {
  if (!script.value || shots.value.length !== count.value || shots.value.some(shot => !shot.visual.trim())) return
  emit('create', count.value, props.source, { ...script.value, panels: shots.value })
}
watch([() => props.source?.projectId, () => props.source?.id, () => props.source?.content, () => props.source?.title], reset)
onBeforeUnmount(cancel)
function back(event) {
  if (!props.open || event.defaultPrevented) return
  event.preventDefault()
  close()
}
watch(() => props.open, open => {
  reset()
  if (open) {
    count.value = 2
    linkSource.value = Boolean(props.source)
  }
})
useTransientLayer({
  id: 'comic-new-page', isOpen: computed(() => props.open), onClose: close,
  initialFocus: () => dialog.value?.querySelector('[aria-pressed="true"]')
})
onMounted(() => window.addEventListener('pinax:mobile-back', back))
onBeforeUnmount(() => window.removeEventListener('pinax:mobile-back', back))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="comic-new" :style="{ zoom: 1 / theme.uiZoom }" @click.self="close">
      <section ref="dialog" role="dialog" aria-modal="true" aria-label="新建漫画页" @keydown="trapFocusWithin($event, dialog)">
        <header><strong>{{ script ? '挑选分镜' : '新建漫画页' }}</strong><button type="button" aria-label="关闭" @click="close"><X :size="22" /></button></header>
        <template v-if="!script">
          <div class="layouts" role="group" aria-label="选择分格">
            <button v-for="n in choices" :key="n" type="button" :aria-pressed="count === n" :disabled="busy" @click="count = n; notice = ''">
              <span :class="{ split: n > 2 }" aria-hidden="true"><i v-for="tile in n" :key="tile"></i></span>
              {{ n }} 格
              <Check v-if="count === n" :size="14" aria-hidden="true" />
            </button>
          </div>
          <label v-if="source"><input v-model="linkSource" :disabled="busy" type="checkbox" />各格使用素材《<span>{{ source.title || '当前素材' }}</span>》</label>
          <div v-if="source && linkSource" class="suggest">
            <div>
              <strong>AI 分镜</strong>
              <small v-if="busy" role="status">正在用文本模型生成 {{ target }} 个镜头…</small>
              <small v-else>{{ target > count ? '生成 4 个镜头，挑选 ' + count + ' 个' : '生成 ' + target + ' 个镜头并预览' }}，暂不生图</small>
            </div>
            <button v-if="busy" type="button" @click="stop">停止等待</button>
            <button v-else type="button" @click="suggest"><Sparkles :size="16" aria-hidden="true" />生成分镜</button>
          </div>
          <p v-if="notice" role="status">{{ notice }}</p>
          <button class="create" type="button" :disabled="busy" @click="emit('create', count, linkSource ? source : null)">创建 {{ count }} 格漫画页</button>
        </template>
        <template v-else>
          <div class="review-heading">
            <strong>{{ script.title }}</strong>
            <small>{{ count < target ? '按故事顺序选取镜头，可直接修改画面描述' : '检查每格画面描述，确认后建页' }}</small>
          </div>
          <div class="shots">
            <div v-for="(shot, index) in script.panels" :key="shot.id" class="shot" :class="{ picked: selected.includes(index) }">
              <label>
                <input v-if="count < target" v-model="selected" type="checkbox" :value="index" :disabled="!selected.includes(index) && selected.length >= count" />
                镜头 {{ index + 1 }}
              </label>
              <textarea v-model="shot.visual" :aria-label="'镜头 ' + (index + 1) + ' 画面描述'" rows="2"></textarea>
              <small v-if="shot.caption">{{ shot.caption }}</small>
              <small v-for="(line, i) in shot.dialogue" :key="i">{{ line.speaker }} {{ line.text }}</small>
            </div>
          </div>
          <div class="decide">
            <button type="button" @click="reset">返回选格</button>
            <button type="button" class="create" :disabled="selected.length !== count || shots.some(shot => !shot.visual.trim())" @click="adopt">
              {{ selected.length !== count ? '已选 ' + selected.length + ' / ' + count : shots.some(shot => !shot.visual.trim()) ? '请补全描述' : '采用并创建 ' + count + ' 格' }}
            </button>
          </div>
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.comic-new { position: fixed; inset: 0; z-index: 2000; display: flex; align-items: end; justify-content: center; background: color-mix(in srgb, var(--archive-ink) 36%, transparent); }
section { width: min(100%, 520px); box-sizing: border-box; max-height: 96dvh; overflow-y: auto; background: var(--archive-paper-soft); color: var(--archive-ink); padding: 10px 18px calc(16px + env(safe-area-inset-bottom, 0px)); border-radius: 22px 22px 0 0; }
header { display: flex; justify-content: space-between; align-items: center; font-size: 18px; margin-bottom: 12px; }
button { display: grid; place-items: center; min-height: 44px; min-width: 44px; border: none; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.layouts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.layouts button { position: relative; gap: 8px; padding: 14px 6px 10px; border: 1px solid var(--border); border-radius: 12px; font-size: 14px; }
.layouts svg { position: absolute; right: 4px; top: 4px; }
.layouts span { display: grid; width: 34px; height: 46px; gap: 3px; }
.split { grid-template-columns: 1fr 1fr; }
i { border: 1.5px solid currentColor; background: color-mix(in srgb, currentColor 8%, transparent); }
button[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); font-weight: 650; }
label { display: flex; align-items: center; white-space: nowrap; min-height: 48px; font-size: 14px; }
label span { overflow: hidden; text-overflow: ellipsis; }
input { width: 18px; height: 18px; margin: 0 8px 0 0; accent-color: var(--accent); }
p { font-size: 14px; line-height: 1.5; margin: 8px 0; color: var(--danger); }
button:disabled { opacity: .52; cursor: default; }
.suggest, .decide { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 0 0; border-top: 1px solid var(--border); }
.suggest button, .decide > button:first-child { display: flex; flex: none; align-items: center; gap: 6px; padding: 0 12px; color: var(--accent); background: color-mix(in srgb, var(--accent) 9%, transparent); border-radius: 12px; }
.suggest strong, .review-heading strong { display: block; font-size: 15px; overflow-wrap: anywhere; }
small { display: block; color: var(--archive-ink-soft); font-size: 13px; line-height: 1.55; overflow-wrap: anywhere; }
.shots { margin-block: 10px; }
.shot { padding-bottom: 10px; border-top: 1px solid var(--border); }
.shot.picked label { color: var(--accent); font-weight: 650; }
.shot textarea { box-sizing: border-box; width: 100%; min-height: 72px; font: inherit; font-size: 16px; line-height: 1.5; border: 1px solid var(--border); padding: 10px; border-radius: 10px; color: inherit; background: var(--archive-paper); }
.decide { position: sticky; bottom: 0; background: var(--archive-paper-soft); }
.decide .create { margin-top: 0; }
.create { width: 100%; min-height: 50px; margin-top: 16px; border-radius: 14px; background: var(--accent); color: var(--accent-text, white); font-weight: 650; }
</style>
