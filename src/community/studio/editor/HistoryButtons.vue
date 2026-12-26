<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
defineProps({ composing: Boolean, canUndo: Boolean, canRedo: Boolean })
defineEmits(['move'])
</script>
<template>
  <button
    aria-label="撤销"
    :aria-disabled="!canUndo || composing"
    @mousedown.prevent
    @click="$emit('move', 'undo')"
  >
    <InkIcon name="arrow-arc-left" />
  </button>
  <button
    aria-label="重做"
    :aria-disabled="!canRedo || composing"
    @mousedown.prevent
    @click="$emit('move', 'redo')"
  >
    <InkIcon name="arrow-arc-right" />
  </button>
</template>
<style scoped>
button[aria-disabled="true"] { opacity: 0.36; }
</style>
