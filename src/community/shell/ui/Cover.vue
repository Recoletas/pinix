<script setup>
import { ref } from 'vue'
import { isSampleArt } from '../../../../community/sampleArt.mjs'
import { imageUrl } from '../runtime/scope'
import { options } from '../runtime/theme'
defineProps({ source: String })
const failed = ref()
</script>
<template>
  <!-- The adjacent heading already names the work. A failed cover leaves the text link intact. -->
  <img
    v-if="source && source !== failed && !options.pure"
    :key="source"
    :src="imageUrl(source)"
    :data-print="isSampleArt(source) ? source : undefined"
    alt=""
    @error="failed = source"
  />
</template>
<style scoped>
/* Titles use a cropped detail. Reader plates and the gallery retain the full scan. */
:is(.frontispiece .art,.feature-main,.jacket,.picture,.album span) > img[data-print='classic-snow.webp'] {
  scale: 1.26;
  object-position: 50% 95%;
  filter: saturate(.50) brightness(1.47) contrast(1.15);
}
:is(.frontispiece .art,.feature-main,.jacket,.picture,.album span) > img[data-print='classic-plum.webp'] { scale: 1.19; filter: brightness(1.2); }
:is(.frontispiece .art,.feature-main,.jacket,.picture) > img[data-print='classic-cricket.webp'] { scale: 1.07; object-position: 82% 39%; filter: brightness(1.14); }
</style>
