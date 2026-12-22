import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import 'vant/lib/style/base.css'
import 'vant/lib/overlay/index.css'
import 'vant/lib/popup/index.css'
import 'vant/lib/loading/index.css'
import 'vant/lib/button/index.css'
import 'vant/lib/dialog/index.css'
import 'vant/lib/toast/index.css'
import 'vant/lib/pull-refresh/index.css'
import 'vant/lib/swipe/index.css'
import 'vant/lib/swipe-item/index.css'
import 'vant/lib/image/index.css'
import 'vant/lib/image-preview/index.css'
import '../styles/main.css'
import '../styles/themes/legacy.css'
import '../styles/experience-reading.css'
import '../styles/workbench-controls.css'
import '../styles/mobile-native.css'
import './mobile-vant-bridge.css'
import './community.css'
import { installMobileLifecycle } from '../platform/lifecycle/mobileLifecycle'
import { isNativePlatform } from '../platform/runtime'
import Community from './Community.vue'
import Home from './Home.vue'
import World from './World.vue'
import Reader from './Reader.vue'
import { bindRouter, applyTheme, restoreScroll } from './state'
import { lastWritingRoute } from './writing/locations'

const routes = [
  ['/', Home],
  ['/worlds', Home],
  ['/fandom/:name', () => import('./Fandom.vue')],
  ['/search', Home],
  ['/shelf', Home],
  ['/profile/:user', Home],
  ['/world/:id', World],
  ['/world/:id/:object', World],
  ['/read/:id/:chapter?', Reader],
  ['/settings', () => import('./Settings.vue')],
  ['/messages', () => import('./Messages.vue')],
  ['/writing', () => import('./writing/Library.vue')],
  ['/writing/relay', () => import('./writing/Relay.vue')],
  ['/writing/release/:bookId', () => import('./writing/PublishChapters.vue')],
  ['/writing/notes/:noteId', () => import('./writing/Manuscript.vue')],
  ['/writing/:bookId/:chapterId', () => import('./writing/Manuscript.vue')],
  ['/write', () => import('./Write.vue')],
  ['/:pathMatch(.*)*', Home],
].map(([path, component]) => ({ path, component, ...(path==='/fandom/:name'?{name:'fandom'}:{}) }))
// Read before hash history initializes an empty app launch to #/.
const resume = location.hash ? null : localStorage.getItem(lastWritingRoute)
const router = createRouter({ history: createWebHashHistory(), routes, scrollBehavior: restoreScroll })
if (resume === '/writing' || resume?.startsWith('/writing/')) {
  const unbind = router.beforeEach((to) => {
    unbind()
    if (to.path === '/') return resume
  })
}
router.afterEach((to, from, failure) => {
  if (failure) return
  if (to.path.startsWith('/writing')) {
    localStorage.setItem(lastWritingRoute, to.path === '/writing/relay' || to.path.startsWith('/writing/release/') || (to.params.noteId && to.query.new) ? '/writing' : to.path)
  } else localStorage.removeItem(lastWritingRoute)
})
bindRouter(router)
applyTheme()
createApp(Community).use(router).mount('#app')
void installMobileLifecycle(router)
if (import.meta.env.PROD && !isNativePlatform() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {
    document.documentElement.dataset.offline = 'unavailable'
  })
}
