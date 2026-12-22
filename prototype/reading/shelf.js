import { computed, reactive, ref, watch, watchEffect } from 'vue'
import { read } from './issue'

// Separate from online identity, drafts, and official reading progress.
const key = 'pinix.reading.sample.v1'
export const shelf = reactive({ size: 18, theme: 'system', saved: [], recent: {} })
export const temporary = ref(false)
try {
  Object.assign(shelf, JSON.parse(localStorage.getItem(key)))
} catch {
  temporary.value = true
}
watch(shelf, () => {
  if (temporary.value) return
  try {
    localStorage.setItem(key, JSON.stringify(shelf))
  } catch {
    temporary.value = true
  }
})

const system = matchMedia('(prefers-color-scheme: dark)')
const night = ref(system.matches)
system.addEventListener('change', () => (night.value = system.matches))
export const dark = computed(() => (shelf.theme === 'system' ? night.value : shelf.theme === 'dark'))
watchEffect(() => {
  const root = document.documentElement
  root.classList.toggle('theme-dark', dark.value)
  root.classList.toggle('theme-light', !dark.value)
  document.querySelector('[name="theme-color"]').content = getComputedStyle(root)
    .getPropertyValue('--surface-workbench')
    .trim()
})

export function save(id) {
  if (shelf.saved.includes(id)) shelf.saved = shelf.saved.filter((k) => k !== id)
  else shelf.saved.unshift(id)
}
export function resume(id) {
  const last = shelf.recent[id]
  return last?.line && !last.done ? { path: read(id), query: { resume: 1 } } : read(id)
}
