<script setup>
import FandomPicker from './FandomPicker.vue'
import PublicationLinks from '../components/community/PublicationLinks.vue'
import { isVisual } from '../../community/fandoms.mjs'

const form = defineModel({ required: true })
defineProps({ chapters: Array, objects: Array, inherited: Array })
</script>
<template>
  <FandomPicker
    v-model="form.fandoms"
    :inherited="inherited"
    :required="isVisual(form.kind) && !form.world"
  />
  <small v-if="form.fandoms?.length">将标注为同人作品。请保留来源署名，仅发布和授权自己的创作部分。</small>
  <slot />
  <PublicationLinks
    v-model="form.connections"
    v-model:tag-at="form.tagAt"
    :tags="form.tags"
    :chapters="chapters"
    :objects="objects"
    :fandoms="form.fandoms"
  />
</template>
