import { computed, ref } from 'vue'
import { installMobileLifecycle as listen } from '../../../platform/lifecycle/mobileLifecycle'
import { isNativePlatform } from '../../../platform/runtime'

const visible = ref(false)

export function installMobileLifecycle(router) {
  return listen(router, undefined, (shown) => {
    visible.value = shown
  })
}

export function useKeyboard() {
  const focused = ref(false)
  const typing = computed(() => focused.value && (!isNativePlatform() || visible.value))
  return { focused, typing }
}
