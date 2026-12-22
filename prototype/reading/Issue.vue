<script setup>
import { BookMarked, Compass, House, Moon, Search, Sun, UserRound } from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import logo from '../../public/pinax-icon-192.png'
import { dark, shelf } from './shelf'
const route = useRoute()
const tabs = [
  ['/', '首页', House],
  ['/explore', '探索', Compass],
  ['/shelf', '书架', BookMarked],
  ['/me', '我的', UserRound],
]
</script>
<template>
  <div class="pinix issue" :class="{ 'has-tabs': route.name !== 'read' }">
    <header v-if="route.name !== 'read'" class="mast">
      <router-link to="/" class="brand"><img :src="logo" width="26" height="26" alt="" />Pinix</router-link>
      <nav class="dock" aria-label="主导航">
        <router-link v-for="[path, label, icon] in tabs" :to="path" :key="path">
          <component :is="icon" />{{ label }}
        </router-link>
      </nav>
      <div class="actions">
        <router-link to="/explore?search=1" aria-label="搜索" class="icon"><Search /></router-link>
        <button
          class="icon"
          :aria-label="dark ? '切换浅色' : '切换深色'"
          @click="shelf.theme = dark ? 'light' : 'dark'"
        >
          <Sun v-if="dark" /><Moon v-else />
        </button>
      </div>
    </header>
    <router-view v-slot="{ Component }">
      <component :is="Component" :key="route.path" />
    </router-view>
  </div>
</template>
