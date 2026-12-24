<script setup>
const face = defineModel('face', { type: String, default: 'serif' })
const font = defineModel('font', { type: Number, required: true })
const leading = defineModel('leading', { type: Number, required: true })
</script>
<template>
  <div class="row">
    字体
    <div class="faces">
      <label
        v-for="[id, label] in [
          ['serif', '宋体'],
          ['sans', '黑体'],
        ]"
        :key="id"
      >
        <input type="radio" v-model="face" :value="id" />
        {{ label }}
      </label>
    </div>
  </div>
  <label class="row"
    >字号 {{ font }}<input aria-label="字号" v-model.number="font" type="range" min="15" max="28"
  /></label>
  <label class="row"
    >行距 {{ leading
    }}<input aria-label="行距" v-model.number="leading" type="range" min="1.4" max="2.4" step=".05"
  /></label>
</template>
<style scoped>
.faces {
  display: flex;
  gap: 6px;
}
.faces label {
  display: grid;
  place-items: center;
  min-width: 76px;
  min-height: 44px;
  border: 1px solid var(--hairline-soft);
  border-radius: 10px;
  cursor: pointer;
  position: relative;
}
.faces label:first-child {
  font: 600 16px/1.2 var(--book-type);
}
.faces label:has(:checked) {
  background: var(--accent-light);
  border-color: currentColor;
}
.faces label:focus-within {
  outline: 1px solid;
}
.faces input {
  position: absolute;
  opacity: 0;
}
</style>
