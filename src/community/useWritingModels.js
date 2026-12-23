import { computed, ref, shallowRef } from 'vue'
import { getItem, setItem } from '../composables/useStorage'
import { apiModelSource, useAssistantModelMenu } from '../composables/useAssistantModelMenu'
import { me, sessionScope } from './state'

export function modelLabel(item) {
  return item?.name || item?.model || ''
}

// Share Pinax's quick list. Keep only an account-scoped selection, never a key or URL.
export function useWritingModels() {
  const catalog = shallowRef()
  const choice = ref()
  const key = () => 'pinix.assistant.selected:' + sessionScope()
  const list = computed(() => catalog.value?.models || [])
  const { visible, error: menuError, toggle } = useAssistantModelMenu(apiModelSource, list, sessionScope)
  const selected = computed(() =>
    choice.value
      ? list.value.find((item) => item.id === choice.value.id && item.model === choice.value.model)
      : list.value[0],
  )
  const quota = computed(() => {
    if (!me.value || !catalog.value?.authenticated) return null
    return { ...selected.value, vision: catalog.value.vision }
  })
  function load(data, carry) {
    const guest = catalog.value && !catalog.value.authenticated && me.value ? choice.value : null
    catalog.value = data && { ...data, authenticated: Boolean(me.value) }
    choice.value = carry || getItem(key()) || guest
    if (data && (carry || guest) && selected.value) select(selected.value)
  }
  function select(item) {
    const preference = { id: item.id, model: item.model }
    if (!setItem(key(), preference)) throw Error('无法保存模型选择，请检查本机存储。')
    choice.value = preference
  }
  function debit(result, picture) {
    const current = catalog.value
    if (picture)
      catalog.value = {
        ...current,
        vision: { ...current.vision, remaining: result.remaining },
      }
    else
      catalog.value = {
        ...current,
        models: list.value.map((item) => ({ ...item, ...result.limits[item.id] })),
      }
  }
  return { catalog, choice, list, visible, menuError, toggle, selected, quota, load, select, debit }
}
