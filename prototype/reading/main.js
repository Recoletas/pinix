import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import 'vant/lib/style/base.css'
import 'vant/lib/overlay/index.css'
import 'vant/lib/popup/index.css'
import 'vant/lib/loading/index.css'
import 'vant/lib/swipe/index.css'
import 'vant/lib/swipe-item/index.css'
import 'vant/lib/image/index.css'
import 'vant/lib/image-preview/index.css'
import '../../src/styles/main.css'
import '../../src/styles/themes/legacy.css'
import '../../src/styles/experience-reading.css'
import '../../src/styles/workbench-controls.css'
import '../../src/community/shell/mobile-vant-bridge.css'
import '../../src/community/shell/community.css'
import Issue from './Issue.vue'
import Home from './Home.vue'
import Reader from './Reader.vue'
import Library from './Library.vue'
import Preferences from './Preferences.vue'
import { stories } from './issue'
import { shelf } from './shelf'
import './paper.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/explore', component: Library },
    { path: '/shelf', component: Library },
    { path: '/me', component: Preferences, props: { details: true } },
    { path: '/read/:id', name: 'read', component: Reader, props: true },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  async scrollBehavior(to, from, saved) {
    if (to.path === from.path && to.query.q !== from.query.q) return
    await document.fonts.ready
    if (saved) return saved
    if (to.name === 'read' && (to.query.resume || !from.matched.length)) {
      const last = shelf.recent[to.params.id]
      if (!last?.done && last?.line) {
        const el = document.getElementById('line-' + last.line)
        if (el) return { el, top: parseFloat(getComputedStyle(el).scrollMarginTop) }
      }
    }
    return { top: 0 }
  },
})
router.beforeEach((to) => {
  if (to.name === 'read' && !Object.hasOwn(stories, to.params.id)) return '/'
})
router.afterEach((to) => {
  document.title = (stories[to.params.id]?.title || '夜读') + ' · Pinix'
})
createApp(Issue).use(router).mount('#app')
