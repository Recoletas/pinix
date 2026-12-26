<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { fingerprint, positionsFor } from '../../../../shared/relayPictures.js'
import { resolvedText } from '../../../../shared/relayText.js'

const props = defineProps({ row: Object, load: Function })
const emit = defineEmits(['choose', 'references'])
const urls = ref({}),
  errors = ref({}),
  expanded = ref(false)
const options = computed(() => props.row.options)
const selected = computed(() => options.value?.filter((o) => o.selected).length)
const incoming = computed(() => {
  const { payload, compare, current, written } = props.row
  if (!payload) return []
  const body = written ? current.payload.body : resolvedText(compare, payload)?.body
  return payload.pictures.map((file) => ({
    ...file,
    positions: body == null ? null : positionsFor(payload.body, body, file),
  }))
})
const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MiB' : Math.ceil(n / 1024) + ' KiB')
let alive = true
const enlarged = ref('')
onMounted(async () => {
  for (const file of incoming.value) {
    if (!alive) return
    try {
      const blob = await props.load(file.hash)
      if (!alive) return
      urls.value[file.hash] = URL.createObjectURL(blob)
    } catch (error) {
      errors.value[file.hash] = error.message
    }
  }
})
async function open() {
  expanded.value = !expanded.value
  if (!expanded.value) return
  for (const file of options.value) {
    if (!alive || !expanded.value) break
    if (urls.value[file.id]) continue
    try {
      const blob = await props.load(file.id)
      if (!file.hash) file.hash = await fingerprint(blob)
      if (!alive) return
      urls.value[file.id] = URL.createObjectURL(blob)
      file.size = blob.size
      delete errors.value[file.id]
    } catch (error) {
      errors.value[file.id] = error.message
    }
  }
}
onBeforeUnmount(() => {
  alive = false
  for (const url of Object.values(urls.value)) URL.revokeObjectURL(url)
})
</script>

<template>
  <div v-if="options" class="originals">
    <button type="button" :aria-expanded="expanded" @click="open">
      <InkIcon name="image" :size="16" />
      {{ selected ? '已选 ' + selected + ' 张' : '附原图 · ' + options.length }}
      <InkIcon name="caret-down" :size="14" />
    </button>
    <template v-if="expanded">
      <div v-for="(file, i) in options" :key="file.id" class="option">
        <label>
          <input
            type="checkbox"
            :checked="file.selected"
            :disabled="!urls[file.id]"
            :aria-label="'附上原图 ' + (i + 1)"
            @change="emit('choose', file)"
          />
          <img v-if="urls[file.id]" :src="urls[file.id]" alt="" />
          <span>
            <strong>{{
              file.placements[0]?.caption || (file.generated ? '试画' : '参考图') + ' ' + (i + 1)
            }}</strong>
            <small v-if="errors[file.id]" role="alert">{{ errors[file.id] }}</small>
            <small v-else>
              {{ file.size ? size(file.size) : '读取中…' }}
              <template v-if="!file.reference">
                <template v-for="p in file.placements" :key="p.placement">
                  · 第 {{ p.after + 1 }} 段后</template
                >
              </template>
              <template v-if="file.skipped"> · {{ file.skipped }} 处无对应段落</template>
            </small>
          </span>
        </label>
        <label v-if="file.selected && file.placements.length" class="ref-only">
          <input type="checkbox" v-model="file.reference" />只发原图，省去位置和图注
        </label>
      </div>
    </template>
  </div>
  <div v-else class="received">
    <strong>原图 · {{ incoming.length }}</strong>
    <div
      v-for="(pic, i) in incoming"
      :key="pic.hash"
      class="receipt"
      :class="{ large: enlarged === pic.hash }"
    >
      <button
        v-if="urls[pic.hash]"
        :aria-label="'预览来图 ' + (i + 1)"
        :aria-expanded="enlarged === pic.hash"
        @click="enlarged = enlarged === pic.hash ? '' : pic.hash"
      >
        <img :src="urls[pic.hash]" alt="" />
      </button>
      <span>
        {{ pic.generated ? '试画' : '参考图' }} {{ i + 1 }} · {{ size(pic.size) }}
        <small v-if="errors[pic.hash]">{{ errors[pic.hash] }}</small>
        <template v-if="!row.references && pic.placements.length">
          <small v-if="!pic.positions">先选定正文，再核对位置</small>
          <small v-for="p in pic.positions" :key="p.placement">
            {{ p.index < 0 ? '待定位' : '第 ' + (p.index + 1) + ' 段后' }} ·
            {{ p.caption || p.original.anchor.quote }}
          </small>
        </template>
      </span>
    </div>
    <label v-if="incoming.some((p) => p.placements.length)">
      <input
        type="checkbox"
        :checked="row.references"
        @change="emit('references', $event.target.checked)"
      />只收原图，保留本机排版
    </label>
  </div>
</template>

<style scoped>
.originals {
  margin: -3px 0 8px 28px;
}
.originals button,
label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--relay-touch, 34px);
  cursor: pointer;
}
.originals button {
  color: var(--accent);
  font-size: 13px;
  padding: 0;
}
[aria-expanded='true'] svg:last-child {
  transform: rotate(180deg);
}
input[type='checkbox'] {
  flex: none;
  width: 17px;
  height: 17px;
  margin: 0;
  padding: 0;
  accent-color: var(--accent);
}
.option {
  padding: 6px 0;
}
.option img {
  width: 56px;
  height: 56px;
  border-radius: var(--control-radius);
  object-fit: cover;
}
.option span {
  min-width: 0;
  line-height: 1.5;
}
strong {
  font-size: 14px;
  font-weight: 550;
}
.option strong {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
small {
  display: block;
  font-size: 12px;
  color: var(--text-secondary);
}
.ref-only,
.received label {
  font-size: 13px;
  color: var(--text-secondary);
}
.ref-only {
  margin-left: 25px;
}
.received {
  margin: 12px 0;
  padding: 10px 14px;
  border-radius: var(--control-radius);
  background: var(--surface-workbench-muted);
}
.receipt {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 10px 0;
}
.receipt button {
  display: block;
  padding: 0;
  flex: none;
  cursor: zoom-in;
  border: none;
}
.receipt img {
  display: block;
  width: 80px;
  height: 60px;
  object-fit: cover;
  border-radius: 6px;
}
.receipt.large {
  display: grid;
  gap: 6px;
}
.receipt.large button {
  cursor: zoom-out;
}
.receipt.large img {
  width: 100%;
  max-height: 42vh;
  height: auto;
  object-fit: contain;
}
</style>
