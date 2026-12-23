<script setup>
const font = defineModel('font', { type: Number, required: true })
const leading = defineModel('leading', { type: Number, required: true })
</script>
<template>
  <label class="row"
    >字号 {{ font }}<input aria-label="字号" v-model.number="font" type="range" min="15" max="28"
  /></label>
  <label class="row"
    >行距 {{ leading
    }}<input aria-label="行距" v-model.number="leading" type="range" min="1.4" max="2.4" step=".05"
  /></label>
</template>
