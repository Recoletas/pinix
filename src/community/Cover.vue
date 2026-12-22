<script setup>
import { ref } from 'vue'
import { imageUrl, options } from './state'
defineProps({ source: String })
const failed = ref()
</script>
<template>
  <!-- The adjacent heading already names the work. A failed cover leaves the text link intact. -->
  <img
    v-if="source && source !== failed && !options.pure"
    :key="source"
    :src="imageUrl(source)"
    alt=""
    @error="failed = source"
  />
</template>
