import { computed, shallowRef, watch } from 'vue'
import { myPreferences, readingScope, temporary } from '../../shell/runtime/scope'
import { notice } from '../../shell/runtime/navigation'

// Opt-in field notes. Store totals per local profile, never story IDs or event logs.
const key = computed(() => 'pinix.study:' + readingScope())
export const record = shallowRef(null)
export const observing = computed(() => !!record.value && !temporary.value && !myPreferences.value.paused)
let landed
watch(
  key,
  (name) => {
    landed = undefined
    record.value = JSON.parse(localStorage.getItem(name))
  },
  { immediate: true, flush: 'sync' },
)

function day() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000
}
function save(value) {
  try {
    if (value) localStorage.setItem(key.value, JSON.stringify(value))
    else localStorage.removeItem(key.value)
    record.value = value
  } catch {
    notice('本机试读统计保存失败')
  }
}
export function study(enabled) {
  landed = undefined
  save(enabled ? { day: day() } : null)
}
export function observe(changes) {
  if (!observing.value) return
  const totals = { ...record.value }
  if (day() === totals.day + 1) totals.returned = true
  for (const [name, n] of Object.entries(changes)) totals[name] = (totals[name] || 0) + Number(n)
  save(totals)
}
export function issueVisit() {
  if (!observing.value) return
  landed = performance.now()
  observe({ visits: 1 })
}
export function opened({ saved, updated, branch, lead }) {
  if (!observing.value) return
  const first =
    record.value.first == null && landed != null
      ? { first: Math.round((performance.now() - landed) / 1000) }
      : {}
  observe({ opens: 1, saved, updated, branch, lead: lead && landed != null, ...first })
  landed = undefined
}
