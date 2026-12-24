import { relaySession } from '../../../shared/privateRelay'
import { identifyImport, relayText } from '../../../shared/relayText'
import { library as device, keyFor, chapterKey, makeEntry } from './privateLibrary'
import { documentForText } from './manuscriptText'
import { phoneRelayPictures } from './phoneRelayPictures'

// Like manuscripts, receipts survive an Android WebView reset. They are local to
// this device and are excluded from the author's portable manuscript archive.
export function phoneJournal(library = device) {
  return {
    async list() {
      await library.flush()
      return library.snapshot(async (tx) => {
        const heads = (await tx.list()).filter((h) => h.kind === 'relay')
        return Promise.all(heads.map(async (h) => (await tx.read(h.key)).value))
      })
    },
    save(link, remove) {
      const value = JSON.parse(JSON.stringify({ ...link, rev: link.rev + 1 }))
      return library.saveDeviceState(async (tx) => {
        const key = keyFor('relay', link.id)
        const old = await tx.read(key)
        if ((old?.value?.rev || 0) !== link.rev) throw Error('另一窗口已更新了接力，请刷新。')
        await tx.save(remove ? { key, value: null, photos: [] } : makeEntry('relay', value), old)
      })
    },
  }
}

export function phoneRelay(options, library = device) {
  const books = {
    media: phoneRelayPictures(library, options.guard),
    async catalog(bookId) {
      const heads = await library.list()
      const book = heads.find((h) => h.kind === 'book' && h.id === bookId)
      if (!book?.chapterIds.length) return null
      const entries = new Map(
        heads.filter((h) => h.kind === 'chapter' && h.bookId === bookId).map((h) => [h.id, h]),
      )
      return {
        title: book.title,
        order: book.revision,
        chapters: book.chapterIds.map((id) => entries.get(id)),
      }
    },
    async read(bookId, id, catalog) {
      const book = catalog || (await library.read(keyFor('book', bookId))).value
      const entry = await library.read(chapterKey(bookId, id))
      const ch = entry.value
      return {
        entry,
        stamp: ch.revision,
        payload: relayText(book.title, ch.title, ch.content, ch.editorDocument),
      }
    },
    write(target) {
      return library.receiveChapter(target, (previous) => {
        const doc = documentForText(target.desired.body, previous)
        return previous ? doc : identifyImport(doc, target.desired)
      })
    },
  }
  return relaySession({ ...options, side: 'phone', store: phoneJournal(library), books })
}
