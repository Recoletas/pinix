import { createBookService } from '@pinax/core/usecases/bookService'
import { createChapterService } from '@pinax/core/usecases/chapterService'
import { createNoteService } from '@pinax/core/usecases/noteService'
import { applyChapterPatch } from '@pinax/core/domain/chapterPatch'
import { deriveNoteTitle, normalizeNote } from '@pinax/core/domain/note'
import { ok } from '@pinax/core/contracts/result'
import { countWritingText } from '../../../shared/writingTextMetrics'
import { defaultWritingTitle } from '../../../shared/writingLanguage'
import { createWritingStorage } from '../../platform/storage/writingStorage'
import { documentForText } from './manuscriptText'

const uuid = () => crypto.randomUUID()
const time = () => new Date().toISOString()
export const keyFor = (kind, id, bookId = '') => JSON.stringify([kind, bookId, id])
export const chapterKey = (bookId, id) => keyFor('chapter', id, bookId)
export const worldKey = (bookId, id) => keyFor('worldbook', id, bookId)
const missing = () => Object.assign(Error('这份稿件已在其他窗口移除。'), { code: 'REMOVED' })
const conflict = () =>
  Object.assign(Error('此稿有较新的版本，请另存当前文字或重新读取。'), { code: 'STALE_REVISION' })

export function makeEntry(kind, value, bookId = '') {
  return { key: keyFor(kind, value.id, bookId), kind, bookId, id: value.id, value, photos: [] }
}

function summarize(row) {
  if (!row.value) return { key: row.key, seq: row.seq }
  const { title, content = '', chapterIds, updatedAt, revision, sourceKey } = row.value
  const caret = row.kind === 'chapter' ? row.cursor?.start || 0 : 0
  const prefix = content.slice(0, caret).trimEnd()
  const start = Math.max(prefix.lastIndexOf('\n') + 1, prefix.length - 48)
  const excerpt = content.slice(start, start + 88).trim()
  return {
    key: row.key,
    id: row.id,
    bookId: row.bookId,
    kind: row.kind,
    seq: row.seq,
    title,
    updatedAt,
    revision,
    chapterIds,
    ...(row.kind === 'chapter' && {
      opening: content.slice(0, 64).trim().split('\n', 1)[0],
      units: row.value.editorDocument?.content.map((unit) => unit.attrs.unitId),
      scenes: row.value.sceneAnchors,
      branchId: row.value.branchId,
      sessionId: row.value.sessionId,
    }),
    ...(row.kind === 'book' && { worldbookId: row.value.worldbookId }),
    ...(row.kind === 'comic' && {
      panels: row.value.panels.map(p => p.id),
      links: row.value.links.map(({ panelId, refType, refId, hash }) => ({panelId, refType, refId, hash})),
      sequenceId: row.value.sequenceId,
      pageNumber: row.value.pageNumber,
      sequenceTitle: row.value.sequenceTitle,
    }),
    sourceKey,
    ideaBookId: row.value.ideaBookId,
    preview: excerpt,
    count: countWritingText(content),
    opened: row.opened,
    images: row.photos.map((photo) => photo.hash),
  }
}
async function valueOf(promise) {
  const result = await promise
  if (!result.ok) throw Object.assign(Error(result.error.message), result.error)
  return result.value
}

async function current(tx, key) {
  const row = await tx.read(key)
  if (!row?.value) throw missing()
  return row
}

// The Core use cases run inside the same IndexedDB transaction as their record and directory edits.
function services(tx) {
  function port(kind) {
    const key = (...args) => (kind === 'chapter' ? chapterKey(...args) : keyFor(kind, args[0]))
    return {
      async read(...args) {
        return ok((await tx.read(key(...args)))?.value)
      },
      async list(bookId = '') {
        const heads = (await tx.list()).filter((h) => h.kind === kind && h.bookId === bookId)
        return ok(await Promise.all(heads.map(async (h) => (await tx.read(h.key)).value)))
      },
      async create(...args) {
        const value = kind === 'chapter' ? { ...args[1], bookId: args[0] } : args[0]
        const row = makeEntry(kind, value, kind === 'chapter' ? args[0] : '')
        if (await tx.read(row.key)) throw conflict()
        await tx.save(row)
        return ok(value)
      },
      async update(...args) {
        const isChapter = kind === 'chapter'
        const row = await current(tx, key(...args))
        const result = isChapter ? applyChapterPatch(row.value, args[2], args[3]) : ok(args[1])
        if (result.ok) await tx.save({ ...row, value: result.value }, row)
        return result
      },
      async rename(id, title) {
        const row = await current(tx, key(id))
        const value = { ...row.value, title, revision: row.value.revision + 1, updatedAt: time() }
        await tx.save({ ...row, value }, row)
        return ok(value)
      },
      async remove(...args) {
        const row = await current(tx, key(...args))
        if (kind === 'chapter' && row.value.revision !== args[2].expectedRevision) throw conflict()
        await tx.save({ key: row.key, value: null, photos: [] }, row)
        return ok(row.value)
      },
    }
  }
  return {
    books: createBookService({ store: port('book'), idFactory: uuid }),
    chapters: createChapterService({ store: port('chapter'), idFactory: uuid }),
    notes: createNoteService({ store: port('note'), idFactory: uuid }),
  }
}

export function createPrivateLibrary(options = {}) {
  const storage = createWritingStorage({ ...options, summarize })
  const list = () =>
    storage.snapshot(async (tx) => (await tx.list()).filter((h) => h.kind && h.kind !== 'relay'))
  const read = (key) => storage.snapshot((tx) => current(tx, key))

  function createBook(title, chapterTitle = defaultWritingTitle('chapter', 'zh')) {
    return storage.write(async (tx) => {
      const { books, chapters } = services(tx)
      const id = uuid()
      const book = await valueOf(books.create({ title, extra: { chapterIds: [id], revision: 1 } }))
      await valueOf(
        chapters.create(book.id, { id, title: chapterTitle, editorDocument: documentForText('') }),
      )
      return current(tx, chapterKey(book.id, id))
    })
  }

  function append(bookId, title, expectedRevision) {
    return storage.write(async (tx) => {
      const book = await current(tx, keyFor('book', bookId))
      if (expectedRevision !== undefined && expectedRevision !== book.value.revision) throw conflict()
      const { chapters } = services(tx)
      const chapter = await valueOf(chapters.create(bookId, { title, editorDocument: documentForText('') }))
      const b = book.value
      const value = {
        ...b,
        chapterIds: [...b.chapterIds, chapter.id],
        revision: b.revision + 1,
        updatedAt: time(),
      }
      await tx.save({ ...book, value }, book)
      return current(tx, chapterKey(bookId, chapter.id))
    })
  }

  function rename(bookId, title) {
    return storage.write((tx) => valueOf(services(tx).books.rename(bookId, title)))
  }

  function receiveChapter({ bookId, local, desired, stamp, asNew, after, order }, buildDocument) {
    return storage.write(async (tx) => {
      const { books, chapters } = services(tx)
      const book = await tx.read(keyFor('book', bookId))
      const old = await tx.read(chapterKey(bookId, local))
      if (asNew) {
        if (old || book?.value?.revision !== order || book?.value?.chapterIds.at(-1) !== after)
          throw conflict()
        if (!book) {
          await valueOf(
            books.create({
              id: bookId,
              title: desired.bookTitle,
              extra: { chapterIds: [local], revision: 1 },
            }),
          )
        } else {
          const b = book.value
          await tx.save(
            {
              ...book,
              value: {
                ...b,
                chapterIds: [...b.chapterIds, local],
                revision: b.revision + 1,
                updatedAt: time(),
              },
            },
            book,
          )
        }
        await valueOf(
          chapters.create(bookId, {
            id: local,
            title: desired.title,
            content: desired.body,
            editorDocument: buildDocument(),
          }),
        )
      } else {
        if (!book?.value?.chapterIds.includes(local) || old?.value?.revision !== stamp) throw conflict()
        if (old.value.content === desired.body && old.value.title === desired.title) return
        await valueOf(
          chapters.save(bookId, local, {
            title: desired.title,
            content: desired.body,
            editorDocument: buildDocument(old.value.editorDocument),
            expectedRevision: stamp,
          }),
        )
      }
    })
  }

  function fileNote(head, bookId) {
    return storage.write(async (tx) => {
      const note = await current(tx, keyFor('note', head.id))
      if (note.value.revision !== head.revision) throw conflict()
      if (bookId) await current(tx, keyFor('book', bookId))
      return assignNote(tx, note, bookId)
    })
  }

  function assignNote(tx, note, ideaBookId) {
    const value = { ...note.value, ideaBookId, updatedAt: time(), revision: note.value.revision + 1 }
    return tx.save({ ...note, value }, note)
  }

  function remove(head) {
    return storage.write(
      async (tx) => {
        const row = await current(tx, head.key)
        if (head.revision !== row.value.revision) throw conflict()
        const { books, chapters, notes } = services(tx)
        if (row.kind === 'note') return valueOf(notes.remove(row.id))
        if (row.kind === 'comic') return tx.save({ key: row.key, value: null, photos: [] }, row)
        if (row.kind === 'book') {
          if (row.value.worldbookId) {
            const settings = await tx.read(worldKey(row.id, row.value.worldbookId))
            if (settings?.value) await tx.save({ key: settings.key, value: null, photos: [] }, settings)
          }
          for (const note of await tx.list()) {
            if (note.kind === 'note' && note.ideaBookId === row.id)
              await assignNote(tx, await current(tx, note.key), null)
            if (note.kind === 'comic' && note.bookId === row.id)
              await tx.save({ key: note.key, value: null, photos: [] }, await current(tx, note.key))
          }
          for (const id of row.value.chapterIds) {
            const chapter = await current(tx, chapterKey(row.id, id))
            await valueOf(chapters.remove(row.id, id, { expectedRevision: chapter.value.revision }))
          }
          return valueOf(books.remove(row.id))
        }
        const book = await current(tx, keyFor('book', row.bookId))
        const chapterIds = book.value.chapterIds.filter((id) => id !== row.id)
        if (!chapterIds.length) throw Error('这是最后一章，可以从作品列表删除整部作品。')
        await valueOf(chapters.remove(row.bookId, row.id, { expectedRevision: head.revision }))
        await tx.save(
          {
            ...book,
            value: { ...book.value, chapterIds, revision: book.value.revision + 1, updatedAt: time() },
          },
          book,
        )
      },
      undefined,
      head.kind === 'book',
    )
  }

  // The same transaction owns the binding, Core entries and any knowledge decisions.
  function editWorld(target, apply, originals) {
    return storage.write(
      async (tx) => {
        const { bookId, chapterId, chapterRevision, worldbookId, worldRevision } = target
        // A world built before chapter one has its own explicit book-level target.
        // Creating it and collecting a note share this transaction.
        const bookOnly = target.scope === 'book'
        if (bookOnly && target.createTitle) {
          await valueOf(services(tx).books.create({
            id: bookId, title: target.createTitle, worldbookId,
            extra: { chapterIds: [], revision: 1 },
          }))
        }
        const book = await current(tx, keyFor('book', bookId))
        const chapter = bookOnly ? null : await current(tx, chapterKey(bookId, chapterId))
        const previous = await tx.read(worldKey(bookId, worldbookId))
        if (
          book.value.revision !== target.bookRevision ||
          (book.value.worldbookId && book.value.worldbookId !== worldbookId) ||
          (previous?.value?.revision || 0) !== worldRevision ||
          (!bookOnly && (chapter.value.revision !== chapterRevision || !book.value.chapterIds.includes(chapterId)))
        )
          throw Error('本章或设定已更新，请重新打开设定核对。')
        const row = previous?.value
          ? previous
          : makeEntry(
              'worldbook',
              {
                id: worldbookId,
                name: book.value.title,
                entries: [],
                revision: 0,
              },
              bookId,
            )
        const result = await apply({ row, book: book.value, chapter, tx })
        if (!book.value.worldbookId) {
          await tx.save(
            { ...book, value: { ...book.value, worldbookId, revision: book.value.revision + 1 } },
            book,
          )
        }
        const value = { ...row.value, updatedAt: Date.now(), revision: worldRevision + 1 }
        await tx.save({ ...row, value }, previous)
        return result
      },
      originals,
      true,
    )
  }

  async function save(
    base,
    { content, title, cursor, photos = base.photos, origins, originals, offset, restore, readingOrigin, ideaBookId },
  ) {
    const old = base.value
    const edited =
      content !== old.content ||
      (base.kind === 'chapter' && title !== old.title) ||
      photos !== base.photos ||
      origins
    const editorDocument =
      base.kind === 'chapter' && edited
        ? restore
          ? { ...restore, revision: (old.editorDocument.revision || 0) + 1, updatedAt: time() }
          : documentForText(content, old.editorDocument, offset)
        : null
    return storage.write(async (tx) => {
      const stored = await tx.read(base.key)
      if (stored && !stored.value) throw missing()
      if (stored?.value.revision !== old.revision) throw conflict()
      // When rescuing an edit, another tab may already have removed the last copy of a photo.
      if (!stored && photos.length) {
        const kept = []
        for (const photo of photos) {
          if (originals?.has(photo.hash) || (await tx.referenced(photo.hash))) kept.push(photo)
        }
        photos = kept
      }
      const common = { ...base, cursor, photos, opened: Date.now() }
      const put = (value) => tx.save({ ...common, value }, stored)
      if (stored && !edited) return put(stored.value)
      // Add cursor, source and attachment metadata to the same write the Core port requests.
      let saved
      const port = services({
        ...tx,
        save: async (row) => {
          let value = row.value
          if (base.kind === 'note') value = { ...value, content, revision: (old.revision || 0) + 1 }
          if (origins) value = { ...value, noteOrigins: origins }
          saved = await put(value)
        },
      })
      if (base.kind === 'chapter') {
        await valueOf(
          port.chapters.save(base.bookId, base.id, {
            content,
            title,
            editorDocument,
            expectedRevision: old.revision,
          }),
        )
      } else if (!content.trim()) {
        // A photo-first capture is a local draft. No fabricated text enters a Core note.
        return put(
          normalizeNote({
            ...old,
            title: '',
            content,
            wordCount: 0,
            revision: (old.revision || 0) + 1,
            updatedAt: time(),
          }),
        )
      } else if (stored) {
        await valueOf(port.notes.update(base.id, { content, title: deriveNoteTitle(content) }))
      } else {
        if (ideaBookId) await current(tx, keyFor('book', ideaBookId))
        const extra = { ...(readingOrigin && { readingOrigin }), ...(ideaBookId && { ideaBookId }) }
        await valueOf(port.notes.create({ id: base.id, content, extra }))
      }
      return saved
    }, originals)
  }

  return {
    list,
    read,
    receiveChapter,
    saveDeviceState: (change) => storage.write(change),
    createBook,
    append,
    rename,
    fileNote,
    save,
    remove,
    ready: storage.ready,
    openEntry: storage.openEntry,
    discussion: storage.discussion,
    changeDiscussion: storage.changeDiscussion,
    flush: storage.flush,
    readPhoto: storage.readPhoto,
    snapshot: storage.snapshot,
    editComic: storage.write,
    editWorld,
    inspectWorld: (choose) => storage.snapshot(choose, true),
    importRecords: (change, files) => storage.write(change, files, true),
  }
}

export function blankNote(id = uuid()) {
  return makeEntry('note', { id, title: '', content: '', createdAt: time() })
}
export const library = createPrivateLibrary()
