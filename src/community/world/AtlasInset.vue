<script setup>
import { defineAsyncComponent, ref } from 'vue'
import { imageUrl } from '../shell/runtime/scope'

defineOptions({ inheritAttrs: false })
defineProps({ archive: Object })
const Atlas = defineAsyncComponent(() => import('./public/Atlas.vue'))
const view = ref()
defineExpose({ closeList: () => view.value?.closeList(), reveal: (id) => view.value?.reveal(id) })
</script>

<template>
  <div class="atlas-inset">
    <!-- Fetch this visible sheet in parallel with the gesture controls. -->
    <link rel="preload" as="image" :href="imageUrl(archive.map)" fetchpriority="high" />
    <Atlas ref="view" compact :archive="archive" v-bind="$attrs" />
  </div>
</template>

<style scoped>
.atlas-inset {
  overflow: hidden;
  border-radius: 8px;
  width: 100%;
  aspect-ratio: 3 / 2;
  max-height: min(40svh, 338px);
  background: var(--paper-fold);
}
.atlas-inset :deep(.plate),
.atlas-inset :deep(.surface) {
  width: 100%;
  height: 100%;
}
.atlas-inset:has(.atlas-error) {
  aspect-ratio: auto;
  max-height: none;
}
</style>
