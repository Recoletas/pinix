import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import 'vant/lib/index.css'
import '../../src/styles/main.css'
import '../../src/styles/themes/legacy.css'
import '../../src/styles/mobile-native.css'
import '../../src/community/shell/community.css'
import '../../src/community/shell/mobile-vant-bridge.css'
import { applyTheme } from '../../src/community/shell/runtime/theme'
import { bindRouter } from '../../src/community/shell/runtime/navigation'
import { installMobileLifecycle } from '../../src/community/shell/runtime/lifecycle'
import Manuscript from '../../src/community/studio/editor/Manuscript.vue'
import Probe from './Probe.vue'
import Notebook from './Notebook.vue'
import { seed } from './sample'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/writing/:bookId/:chapterId', component: Manuscript },
    { path: '/notebook/:bookId/:chapterId', component: Notebook },
    { path: '/:rest(.*)*', redirect: '/writing/plain/first' },
  ],
})
applyTheme()
bindRouter(router)
async function launch() {
  await seed()
  await router.replace(localStorage.getItem('ime.route') || '/writing/plain/first')
  router.afterEach((to, from, failure) => {
    if (!failure) localStorage.setItem('ime.route', to.path)
  })
  createApp(Probe).use(createPinia()).use(router).mount('#app')
  void installMobileLifecycle(router)
}
void launch()
