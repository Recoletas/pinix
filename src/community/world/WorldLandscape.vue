<script setup>
import { computed, ref } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import { options } from '../shell/runtime/theme'
import AtlasInset from './AtlasInset.vue'
const props = defineProps({ book: Object, archive: Object, memory: Object, places: Array, brief: Boolean })
defineEmits(['map', 'pick'])
const atlas = ref()
const mapped = computed(() => !options.pure && props.archive.map)
defineExpose({ back: () => atlas.value?.closeList() })
</script>

<template>
  <section v-if="mapped || places.length" class="landscape">
    <div class="row">
      <h3 class="spacer">
        {{ brief && !mapped ? '舞台' : '地理'
        }}<small v-if="mapped && book.sample && book.setting">路线示意</small>
      </h3>
      <button v-if="mapped" class="expand" @click="$emit('map')">
        <InkIcon name="map-trifold" />展开地图<InkIcon name="corners-out" />
      </button>
    </div>
    <AtlasInset
      v-if="mapped"
      ref="atlas"
      :archive="archive"
      :memory="memory.map"
      :drawing="book.version + '/' + archive.map.split('/')[0]"
      :focus="memory.place"
      @expand="$emit('map')"
      @select="$emit('map', $event)"
    />
    <button v-if="!mapped && brief" class="stage" @click="$emit('pick', places[0].id)">
      <strong>{{ places[0].name }}<InkIcon name="caret-right" /></strong>
      <span>{{ places[0].text }}</span>
    </button>
  </section>
</template>

<style scoped>
.row {
  min-height: 48px;
}
h3 {
  font: 720 20px/1.45 var(--book-type);
  margin: 0;
}
.expand {
  min-height: 48px;
  gap: 6px;
  padding: 0;
  color: var(--text-secondary);
  font-size: 14px;
}
.expand svg {
  width: 18px;
  height: 18px;
}
.expand svg:last-child {
  width: 14px;
  height: 14px;
}
h3 small {
  display: inline;
  margin-inline-start: 10px;
  font: 400 12px/1.4 var(--ui, sans-serif);
  color: var(--text-secondary);
}
.stage {
  display: block;
  width: 100%;
  text-align: left;
  padding: 0 0 16px;
  border-bottom: 1px solid var(--hairline-soft);
  white-space: normal;
}
.stage strong {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 16px;
  margin-bottom: 6px;
}
.stage svg {
  width: 15px;
  height: 15px;
}
.stage span {
  font: 16px/1.68 var(--prose);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
</style>
