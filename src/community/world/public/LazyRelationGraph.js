import { defineAsyncComponent } from 'vue'

// Reuse the resolved component on return so the list regains its full height
// before the reader's scroll position is restored.
export default defineAsyncComponent(() => import('./RelationGraph.vue'))
