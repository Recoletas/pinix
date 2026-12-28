<script setup>
import { computed } from 'vue'
import { react } from '../runtime/actions'
import { reacted, temporary } from '../runtime/scope'
import InkIcon from './InkIcon.vue'

const props = defineProps({ work: Object, label: Boolean })
const saved = computed(() => reacted('save', props.work.id))
const action = computed(() => saved.value ? '移出书架' : '加入书架')
</script>

<template>
  <button v-if="!temporary" :aria-label="action + '《' + work.title + '》'" :aria-pressed="saved" @click="react('save', work.id)">
    <InkIcon :name="saved ? 'bookmark-fill' : 'bookmark'" />{{ label ? action : '' }}
  </button>
</template>
