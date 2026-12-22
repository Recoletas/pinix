<script setup>
import { ref } from 'vue'
import { Monitor, Moon, Sun, Check } from 'lucide-vue-next'
import { shelf, temporary } from './shelf'
defineProps({ details: Boolean })
const themes = [
  ['system', Monitor, '跟随系统'],
  ['light', Sun, '浅色'],
  ['dark', Moon, '深色'],
]
const confirm = ref(false)
function forget() {
  shelf.recent = {}
  confirm.value = false
}
</script>
<template>
  <section class="preferences" :class="{ narrow: details }">
    <h1 v-if="details">我的</h1>
    <h3>外观</h3>
    <div class="switches">
      <button
        v-for="[key, icon, label] in themes"
        :key="key"
        :aria-pressed="shelf.theme === key"
        @click="shelf.theme = key"
      >
        <component :is="icon" />{{ label }}
      </button>
    </div>
    <h3>正文字号</h3>
    <div class="switches">
      <button
        v-for="size in [16, 18, 20, 22, 24]"
        :key="size"
        :aria-pressed="shelf.size === size"
        @click="shelf.size = size"
      >
        <Check v-if="shelf.size === size" :size="14" />{{ size }}
      </button>
    </div>
    <template v-if="details">
      <p class="specimen" :style="{ fontSize: shelf.size + 'px' }">
        十二月的最后一天，有人送来一只不走的钟。
      </p>
      <h3>关于本期</h3>
      <p>
        短篇、连载、插画和短评均为 AI
        创作的独立试读样本，署名为样本笔名。《铅青时分》采用冬城试读室的两章示例，与作者原稿分开。
      </p>
      <p>
        {{
          temporary
            ? '当前浏览器不允许保存，关闭页面后记录会消失。'
            : '阅读位置、收藏和偏好只存在这台设备的当前浏览器中。'
        }}
      </p>
      <template v-if="Object.keys(shelf.recent).length">
        <button v-if="!confirm" class="link" @click="confirm = true">清空阅读记录</button>
        <div v-else class="row">
          <button class="subtle" @click="confirm = false">取消</button>
          <button class="danger" @click="forget">清空记录，保留收藏</button>
        </div>
      </template>
    </template>
  </section>
</template>
