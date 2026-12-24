<script setup>
import symbols from '../assets/ink-symbols.svg?no-inline'
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <svg aria-hidden="true" viewBox="0 0 256 256" fill="currentColor">
    <use :href="symbols + '#' + name" />
  </svg>
</template>
