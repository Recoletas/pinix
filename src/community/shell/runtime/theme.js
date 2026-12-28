import { reactive, watch } from 'vue'

export const options = reactive({
  theme: 'auto',
  face: 'serif',
  font: 18,
  leading: 1.85,
  paragraphGap: 1,
  tracking: 5,
  bubbles: true,
  pure: false,
  nameHints:false,
  ...JSON.parse(localStorage.getItem('pinix.reading') || '{}'),
})
export function saveOptions() {
  localStorage.setItem('pinix.reading', JSON.stringify(options))
}
// A shelf sort or type adjustment must not reset the current viewing theme.
watch(() => options.theme, () => applyTheme())
const dark = window.matchMedia('(prefers-color-scheme: dark)')
export function applyTheme(theme = options.theme) {
  const on = theme === 'dark' || (theme === 'auto' && dark.matches)
  const root = document.documentElement
  root.classList.toggle('theme-dark', on)
  root.classList.toggle('theme-light', !on)
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root)
    .getPropertyValue('--bg-secondary')
    .trim()
}
dark.addEventListener('change', () => applyTheme())
