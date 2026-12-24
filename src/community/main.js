import { createApp } from 'vue'
import { App as CapacitorApp } from '@capacitor/app'
import { createRouter, createWebHashHistory } from 'vue-router'
import 'vant/lib/style/base.css'
import 'vant/lib/overlay/index.css'
import 'vant/lib/floating-panel/index.css'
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
import Reading from './Reading.vue'
import World from './ReadingMoments.vue'
import { libraryTabs, searchTabs } from './readingChannels'
import Reader from './Reader.vue'
import { bindRouter, applyTheme, notice } from './state'
import { bindDock, restoreScroll } from './dock'
import { lastWritingRoute } from './writing/locations'

const routes = [
  ['/', Reading],
  ['/worlds', World],
  ['/worlds/private/:privateId', World],
  ['/fandom/:name', World],
  ['/search', () => import('./Search.vue')],
  ['/shelf', Home],
  ['/local-read/:book', () => import('./reading/DeviceReader.vue')],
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
  ['/:pathMatch(.*)*', Reading],
].map(([path, component]) => ({ path, component, ...(path==='/fandom/:name'?{name:'fandom'}:{}) }))
// Read before hash history initializes an empty app launch to #/.
const resume = location.hash ? null : localStorage.getItem(lastWritingRoute)
const router = createRouter({ history: createWebHashHistory(), routes, scrollBehavior: restoreScroll })
router.beforeEach(({ path, query, hash }) => {
  if (path === '/' && ['同人', '命题'].includes(query.tab)) return { path: '/search', query }
  if (path !== '/worlds') return
  const { book, tab, ...rest } = query
  if (typeof book === 'string' && book) return { path: '/world/' + encodeURIComponent(book), query: { ...rest, tab }, hash }
  if (tab === '关注') return { path: '/', query }
  if (tab === '世界' || tab === '作品世界') return { path, query: rest }
  if (tab === '书库' || searchTabs.includes(tab) || libraryTabs.includes(tab)) return { path: '/search', query }
})
function writingShortcut(event) {
  if (event?.url === 'pinix://writing/assistant') return '/writing?tool=assistant'
  if (event?.url === 'pinix://writing/draw') return '/writing?tool=draw'
}
if (isNativePlatform()) {
  void CapacitorApp.addListener('appUrlOpen', (event) => {
    const path = writingShortcut(event)
    if (!path) return
    // An open sheet can hold an unsent question or an unconfirmed edit.
    if (document.body.classList.contains('van-overflow-hidden')) return notice('请先处理当前面板中的内容。')
    void router.push(path)
  })
}
if (isNativePlatform() || resume) {
  const unbind = router.beforeEach(async (to) => {
    unbind()
    if (isNativePlatform()) {
      const shortcut = writingShortcut(await CapacitorApp.getLaunchUrl())
      if (shortcut) return shortcut
    }
    if (to.path === '/' && (resume === '/writing' || resume?.startsWith('/writing/') || resume?.startsWith('/local-read/') || resume === '/shelf')) return resume
  })
}
router.afterEach((to, from, failure) => {
  if (failure) return
  if (to.path.startsWith('/writing')) {
    localStorage.setItem(lastWritingRoute, to.path === '/writing/relay' || to.path.startsWith('/writing/release/') || (to.params.noteId && to.query.new) ? '/writing' : to.path)
  } else if (to.path === '/shelf' || to.path.startsWith('/local-read/')) {
    localStorage.setItem(lastWritingRoute, to.path)
  } else localStorage.removeItem(lastWritingRoute)
})
bindRouter(router)
bindDock(router)
applyTheme()
createApp(Community).use(router).mount('#app')
void installMobileLifecycle(router)
if (import.meta.env.PROD && !isNativePlatform() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {
    document.documentElement.dataset.offline = 'unavailable'
  })
}
