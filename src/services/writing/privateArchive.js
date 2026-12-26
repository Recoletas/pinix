import { Zip, ZipPassThrough, strToU8 } from 'fflate'
import { unzipRaw } from 'unzipit'
import { buf as crc32 } from 'crc-32'
import { readPlacement } from './chapterPictures'
import { normalizeChapterRecord } from '@pinax/core/domain/chapter'
import { normalizeBookRecord } from '@pinax/core/domain/book'
import { normalizeNote } from '@pinax/core/domain/note'
import { defaultWritingTitle } from '../../../shared/writingLanguage'
import { getChapterDocument, getWritingDocumentMarkdown } from './writingDocumentSchema'
import { documentForText } from './manuscriptText'
import { parseManuscriptText, validateManuscriptFile, decodeManuscriptBytes } from './writingManuscriptImport'
import { library, makeEntry, chapterKey, keyFor, worldKey } from './privateLibrary'
import { collectBookLedger, selectBookLedger } from '../../platform/storage/writingLedger'
import { checkPrivateMap } from './privateAtlas'
import { checkedPhoto } from './privatePictures'
import { downloadBinaryFile, downloadTextFile } from '../../utils/download'
import { sha256HexOfText, fileFingerprint } from '../storage/backupHash'

const manifest = 'pinix-writing.json'
const uuid = () => crypto.randomUUID()
const invalid = (message) => {
  throw Error(message || '备份内容不完整，未导入。')
}
const rawPhoto = ({ id, hash, type, width, height, size, generated }) => ({
  id,
  hash,
  type,
  width,
  height,
  size,
  ...(generated === true && { generated: true }),
})
function exported(result) {
  if (!result.ok && !result.canceled) throw result.error || Error('无法导出文件。')
  return result.ok
}

export async function exportBook(bookId) {
  const { title, chapters } = await library.snapshot(async (tx) => {
    const { value } = await tx.read(keyFor('book', bookId))
    const chapters = await Promise.all(value.chapterIds.map((id) => tx.read(chapterKey(bookId, id))))
    return { title: value.title, chapters: chapters.map((row) => row.value) }
  })
  const text = chapters.map((ch) => [ch.title, ch.content].filter(Boolean).join('\n')).join('\n\n')
  return exported(await downloadTextFile(text, title + '.txt'))
}

export async function exportLibrary() {
  const entries = await library.inspectWorld(async (tx) => {
    const heads = (await tx.list()).filter((item) => item.kind && item.kind !== 'relay')
    return Promise.all(
      heads.map(async (head) => ({
        ...(await tx.read(head.key)),
        opened: head.opened,
        ...(head.kind === 'worldbook' && { ledger: await collectBookLedger(tx.db, head.bookId) }),
      })),
    )
  })
  if (!entries.length) throw Error('还没有可备份的作品或速记。')
  const parts = []
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    parts.push(new Blob([chunk]))
  })
  function add(name, bytes) {
    const file = new ZipPassThrough(name)
    zip.add(file)
    file.push(bytes, true)
  }
  const assets = new Map()
  const items = entries.map(({ kind, bookId, value, cursor, opened, photos, ledger }) => {
    for (const photo of photos) assets.set(photo.hash, photo)
    return {
      kind,
      bookId,
      value,
      cursor,
      opened,
      photos: photos.map((photo) => ({
        ...rawPhoto(photo),
        ...(kind === 'chapter' &&
          photo.placements?.length && {
            placements: photo.placements.map((p) => readPlacement(p, value.id)),
          }),
      })),
      ledger,
    }
  })
  for (const [hash, photo] of assets) {
    const blob = await checkedPhoto(await library.readPhoto(photo), photo)
    add('images/' + hash, new Uint8Array(await blob.arrayBuffer()))
  }
  const version = items.some((i) => i.kind === 'comic')
    ? 4
    : items.some((i) => i.photos.some((p) => p.placements))
    ? 3
    : items.some((i) => i.ledger)
      ? 2
      : 1
  add(manifest, strToU8(JSON.stringify({ format: 'pinix-writing', version, items })))
  zip.end()
  return exported(
    await downloadBinaryFile(
      new Blob(parts, { type: 'application/zip' }),
      'Pinix-私稿-' + new Date().toISOString().slice(0, 10) + '.zip',
      'application/zip',
    ),
  )
}

function chapter(raw, bookId) {
  const record = normalizeChapterRecord(raw, { bookId })
  if (!record) invalid('有章节缺少编号。')
  const existing = getChapterDocument(record)
  if (raw.editorDocument && !existing) invalid('章节结构无法识别，请检查原包。')
  record.content = (existing ? getWritingDocumentMarkdown(existing) : record.content).replace(/\r\n?/g, '\n')
  record.editorDocument = existing || documentForText(record.content)
  return makeEntry('chapter', record, bookId)
}
function fromBook(source) {
  const book = normalizeBookRecord(source)
  if (!book || !Array.isArray(source.chapters) || source.chapters.length !== book.chapters.length)
    invalid('作品缺少有效章节。')
  if (!book.chapters.length)
    book.chapters.push({ id: uuid(), title: defaultWritingTitle('chapter', 'zh'), content: '' })
  const chapters = book.chapters.map((ch) => chapter(ch, book.id))
  const meta = { ...book, chapters: [], chapterIds: chapters.map((c) => c.id), revision: book.revision || 1 }
  return [makeEntry('book', meta), ...chapters]
}

function worldRow(value, bookId, ledger) {
  if (
    !value?.id ||
    !Array.isArray(value.entries) ||
    !bookId ||
    value.entries.some((e) => !e?.id) ||
    new Set(value.entries.map((e) => e.id)).size !== value.entries.length
  )
    invalid('设定条目编号缺失或重复。')
  const world = { ...value }
  delete world.entriesMap
  return { ...makeEntry('worldbook', { ...world, revision: world.revision || 1 }, bookId), ledger }
}

function legacy(keys, ledger) {
  const books = JSON.parse(keys.writing_books || '[]')
  const notes = JSON.parse(keys.writing_notes || '[]')
  const rows = books.flatMap(fromBook)
  for (const book of books) {
    if (!book.worldbookId) continue
    const raw = keys['worldbook_' + book.worldbookId]
    const world = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (world && world.id !== book.worldbookId) invalid('作品与设定的绑定不一致。')
    const slice = ledger && selectBookLedger(ledger, book.id)
    if (world || slice?.counts.worldClaims)
      rows.push(
        worldRow(
          world || {
            id: book.worldbookId,
            name: book.title,
            entries: [],
          },
          book.id,
          slice,
        ),
      )
  }
  for (const note of notes) {
    const record = normalizeNote(note)
    if (!record) invalid('有速记缺少编号。')
    rows.push(makeEntry('note', { ...record, revision: record.revision || 1 }))
  }
  const warning = '只带入所选作品、绑定的设定和见闻。独立世界书、媒体库和助手记录留在原处。'
  return {
    rows,
    warning: warning + (books.some((b) => !b.chapters.length) ? '空作品会建一个空白首章。' : ''),
  }
}
export async function onDeviceLegacy() {
  const { default: Dexie } = await import('dexie')
  const { MEMORY_HISTORY_DB } = await import('@pinax/core/memory/ledgerSchema')
  const selection = legacy(localStorage)
  const bound = selection.rows.filter((r) => r.kind === 'worldbook')
  if (bound.length && (await Dexie.exists(MEMORY_HISTORY_DB))) {
    const { withLedgerDb } = await import('../memory/ledger/ledgerDb')
    await withLedgerDb((db) =>
      Promise.all(
        bound.map(async (row) => {
          row.ledger = await collectBookLedger(db, row.bookId)
        }),
      ),
    )
  }
  return selection
}
export function fromSubmission(draft, scope) {
  const { content, id } = draft
  const origin = content.from
  const sourceKey = sha256HexOfText(JSON.stringify([scope, id]))
  return {
    rows: fromBook({
      id: uuid(),
      title: content.title || '未命名作品',
      sourceKey,
      sourceRevision: draft.revision || 0,
      ...(origin?.chapter && {
        visualSource: {
          id: origin.id,
          version: origin.version,
          chapter: origin.chapter,
          at: content.at || '',
          actor: content.mode === 'viewpoint' ? content.characters?.[0] || '' : '',
        },
      }),
      chapters: content.chapters.map((c) => ({ id: c.id || uuid(), title: c.title, content: c.body })),
    }),
    warning: origin?.chapter
      ? '复制正文和原作章节标识。试画时按原作授权取图，原草稿与图片留在原账号。'
      : '仅复制投稿正文，原草稿与图片留在原账号。',
  }
}

async function openArchive(file) {
  const { entries } = await unzipRaw(file)
  const zip = new Map()
  for (const entry of entries) {
    if (entry.isDirectory) continue
    if (zip.has(entry.name)) invalid('备份中有重名文件。')
    // unzipit 2.0.0 exposes the central-directory checksum on the raw record.
    const bytes = new Uint8Array(await entry.arrayBuffer())
    if ((crc32(bytes) >>> 0) !== entry._rawEntry.crc32) invalid('备份内容校验失败。')
    zip.set(entry.name, entry)
  }
  if (!zip.has(manifest)) {
    const { inspectWorkspaceEntries } = await import('../storage/workspaceBackupBundle')
    const result = await inspectWorkspaceEntries(zip)
    if (!result.valid) invalid(result.errors.join('、'))
    const { keys } = await zip.get('local-storage.json').json()
    const ledger = zip.get('ledger/fact-ledger.json')
    const selection = legacy(keys, await ledger?.json())
    selection.skipped = [...result.media.add, ...result.media.skip, ...result.media.overwrite].map(
      (asset) => asset.name || asset.title || asset.id,
    )
    const skipped = [...result.media.missingBinaryIds, ...result.media.unrestoreable]
    if (skipped.length) selection.warning += ' 备份缺少或无法读取的媒体编号为 ' + skipped.join('、')
    return selection
  }
  const payload = await zip.get(manifest).json()
  if (
    payload.format !== 'pinix-writing' ||
    ![1, 2, 3, 4].includes(payload.version) ||
    !Array.isArray(payload.items)
  )
    invalid()
  const comics = payload.version === 4 && await import('./comicDrafts')
  const rows = payload.items.map(({ kind, bookId, value, cursor, opened, photos, ledger }) => {
    let row
    if (!value || !Number.isSafeInteger(value.revision) || value.revision < 0 || !Array.isArray(photos))
      invalid()
    if (kind === 'chapter') row = chapter(value, bookId)
    else if (kind === 'comic' && comics) row = comics.restorePage(bookId, value, photos, cursor)
    else if (kind === 'worldbook' && payload.version >= 2 && ledger) row = worldRow(value, bookId, ledger)
    else if (
      kind === 'book' &&
      Array.isArray(value.chapterIds) &&
      !value.chapters?.length &&
      normalizeBookRecord(value)
    )
      row = makeEntry('book', value)
    else if (kind === 'note' && typeof value.content === 'string' && normalizeNote(value))
      row = makeEntry('note', value)
    else invalid()
    for (const photo of photos) {
      if (!/^[a-f0-9]{64}$/.test(photo.hash) || !/^image\/(jpeg|png|webp|avif|gif)$/i.test(photo.type))
        invalid()
    }
    if (kind === 'worldbook') checkPrivateMap(value, photos)
    const ids = new Set()
    const references = photos.map((photo) => {
      const ref = rawPhoto(photo)
      if (!photo.placements) return ref
      if (kind !== 'chapter' || payload.version < 3 || !Array.isArray(photo.placements)) invalid()
      ref.placements = photo.placements.map((item) => {
        const image = readPlacement(item, value.id)
        if (ids.has(image.placement)) invalid('同一章的插图位置重复。')
        ids.add(image.placement)
        return image
      })
      return ref
    })
    return { ...row, cursor, opened, photos: references }
  })
  return { rows, zip }
}

export async function openManuscript(file) {
  if (/\.zip$/i.test(file.name)) return openArchive(file)
  const valid = validateManuscriptFile(file)
  if (!valid.ok) invalid(valid.message)
  const decoded = decodeManuscriptBytes(await file.arrayBuffer())
  if (!decoded.ok) invalid(decoded.message)
  const parsed = parseManuscriptText({ text: decoded.text, filename: file.name, preserveIndent: true })
  if (!parsed.ok) invalid(parsed.message)
  const sourceKey = await fileFingerprint(file)
  const create = (single, title) =>
    fromBook({
      title,
      id: uuid(),
      sourceKey,
      chapters: (single ? [{ title: '正文', content: parsed.text }] : parsed.chapters).map((ch) => ({
        id: uuid(),
        ...ch,
      })),
    })
  return {
    rows: create(false, parsed.title),
    create,
    detected: parsed.detected,
    firstLine: parsed.text.slice(0, 52),
  }
}

export function importGroups({ rows }, existing) {
  const byKey = new Map(rows.map((row) => [row.key, row]))
  if (byKey.size !== rows.length || rows.some((row) => typeof row.id !== 'string' || !row.id)) invalid()
  const groups = rows
    .filter((row) => ['book', 'note'].includes(row.kind))
    .map((row) => {
      const ids = row.kind === 'book' ? row.value.chapterIds : []
      const chapters = ids.map((id) => byKey.get(chapterKey(row.id, id)))
      if (
        row.kind === 'book' &&
        (new Set(ids).size !== ids.length || chapters.includes(undefined))
      )
        invalid()
      const present = existing.find(
        (h) => row.key === h.key || (row.value.sourceKey && row.value.sourceKey === h.sourceKey),
      )
      const world =
        row.kind === 'book' && row.value.worldbookId
          ? byKey.get(worldKey(row.id, row.value.worldbookId))
          : null
      if (row.kind === 'book' && !ids.length && !world) invalid('没有章节的作品必须包含绑定的私人档案。')
      const supplement =
        world &&
        present?.key === row.key &&
        present.worldbookId === world.id &&
        !existing.some((head) => head.key === world.key)
      const comics = row.kind === 'book' ? rows.filter(r=>r.kind === 'comic' && r.bookId === row.id) : []
      return { row, chapters, comics, world, supplement, present: supplement ? null : present }
    })
  if (groups.reduce((total, g) => total + g.chapters.length + g.comics.length + 1 + Number(!!g.world), 0) !== rows.length)
    invalid()
  if (!groups.length) invalid('没有找到作品或速记。')
  return groups
}

export async function acceptImport(groups, zip) {
  const selected = groups.flatMap((g) =>
    g.supplement ? [g.world] : [g.row, ...g.chapters, ...(g.world ? [g.world] : []), ...g.comics],
  )
  const originals = new Map()
  for (const row of selected) {
    for (const photo of row.photos) {
      if (originals.has(photo.hash)) continue
      const entry = zip?.get('images/' + photo.hash)
      if (!entry) invalid('找不到备份中的参考图。')
      const blob = await entry.blob(photo.type)
      originals.set(photo.hash, await checkedPhoto(blob, photo))
    }
  }
  return library.importRecords(async (tx) => {
    const existing = await tx.list()
    const sources = new Set(existing.map((h) => h.sourceKey).filter(Boolean))
    const books = new Set([...existing, ...selected].filter((h) => h.kind === 'book').map((h) => h.id))
    for (const row of selected) {
      const earlier = await tx.read(row.key)
      if (earlier?.value || sources.has(row.value.sourceKey)) invalid('稿件已存在，请重新核对目录。')
      if (
        row.kind === 'worldbook' &&
        (await tx.read(keyFor('book', row.bookId)))?.value?.worldbookId !== row.id
      )
        invalid('作品已移除或更换设定，请重新核对目录。')
      const unassigned = row.kind === 'note' && row.value.ideaBookId && !books.has(row.value.ideaBookId)
      await tx.save(unassigned ? { ...row, value: { ...row.value, ideaBookId: null } } : row, earlier)
    }
    return groups.length
  }, originals)
}
