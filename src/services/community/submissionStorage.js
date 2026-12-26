// The namespace is shared with existing on-device drafts and keeps accounts separate.
export function submissionStorage(scope, storage = localStorage) {
  const prefix = 'pinix.draft:' + scope + ':'
  const read = (id) => JSON.parse(storage.getItem(prefix + id) || 'null')
  return {
    read,
    save: (item) => storage.setItem(prefix + item.id, JSON.stringify(item)),
    remove: (id) => storage.removeItem(prefix + id),
    summaries() {
      const list = []
      for (const key of Object.keys(storage)) {
        if (!key.startsWith(prefix)) continue
        const item = read(key.slice(prefix.length))
        if (item?.id && item.content) {
          list.push({
            id: item.id,
            title: item.content.title || '',
            revision: item.revision || 0,
            date: item.updatedAt,
            localOnly: !item.revision,
            dirty: Boolean(item.dirty),
          })
        }
      }
      return list
    },
  }
}
