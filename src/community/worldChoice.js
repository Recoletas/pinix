import { readingScope, temporary } from './state'

export const choiceKey = () => 'pinix.world:' + readingScope() + ':' + temporary.value
export function rememberWorld(selection) {
  sessionStorage.setItem(choiceKey(), JSON.stringify(selection))
}
export function showInArchive(router, bookId, entryId) {
  rememberWorld({ privateId: bookId, entryId })
  return router.push('/worlds')
}
