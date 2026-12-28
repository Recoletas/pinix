<script setup>
defineProps({ previous: String, text: String, tail: String, following: String, opening: Boolean })
</script>

<template>
  <span class="passage">
    <span v-if="previous" class="echo above"><span>{{ previous }}</span></span>
    <span class="focus" :class="{ opening }">
      <span>{{ text }}<span v-if="tail" class="tail">{{ tail }}</span></span>
    </span>
    <span v-if="following" class="echo below">{{ following }}</span>
  </span>
</template>

<style scoped>
.passage {
  display: block;
  min-width: 0;
  overflow-wrap: anywhere;
  text-spacing-trim: trim-start;
  font: 470 clamp(15px, 4.15vw, 17px)/1.72 var(--prose);
  line-break: strict;
  letter-spacing: .045em;
}
.focus, .echo {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.focus { max-height: 5.16em; justify-content: flex-end; }
.focus.opening { justify-content: flex-start; }
.focus > span, .echo > span { flex: none; }
.tail { opacity: .86; }
.echo {
  height: 1.65em;
  opacity: .36;
  filter: blur(.6px);
  pointer-events: none;
  user-select: none;
}
.above {
  justify-content: flex-end;
  mask-image: linear-gradient(transparent, black 76%);
}
.above > span {
  white-space: nowrap;
  min-width: 100%;
  align-self: flex-end;
}
.below { mask-image: linear-gradient(black 22%, transparent); }
@media (prefers-contrast: more), (forced-colors: active) {
  .echo { mask-image: none; opacity: .78; filter: none; }
}
@media (max-height: 520px) {
  .echo { display: none; }
  .focus { max-height: 3.44em; }
}
</style>
