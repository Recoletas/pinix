<script setup>
import symbols from '../../../assets/ink-symbols.svg?no-inline'
defineProps({ name: { type: String, required: true }, size: Number })
</script>

<template>
  <svg aria-hidden="true" viewBox="0 0 256 256" fill="currentColor" :style="size && {width: size + 'px',height: size + 'px'}">
    <use :href="symbols + '#' + name" />
  </svg>
</template>
