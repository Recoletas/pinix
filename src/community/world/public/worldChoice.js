export function showInArchive(router, bookId, entryId) {
  return router.push({ path: '/worlds/private/' + encodeURIComponent(bookId), query: { entry: entryId } })
}
