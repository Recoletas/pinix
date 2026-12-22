import JSZip from 'jszip'
import { normalizeChapterRecord } from '@pinax/core/domain/chapter'
import { normalizeBookRecord } from '@pinax/core/domain/book'
import { normalizeNote } from '@pinax/core/domain/note'
import { defaultWritingTitle } from '../../../shared/writingLanguage'
import { getChapterDocument, getWritingDocumentMarkdown } from './writingDocumentSchema'
import { documentForText } from './manuscriptText'
import { parseManuscriptText, validateManuscriptFile, decodeManuscriptBytes } from './writingManuscriptImport'
import { library, makeEntry, chapterKey, keyFor } from './privateLibrary'
import { checkedPhoto } from './privatePictures'
import { downloadBinaryFile, downloadTextFile } from '../../utils/download'
import { sha256HexOfText, fileFingerprint } from '../storage/backupHash'

const manifest = 'pinix-writing.json'
const uuid = () => crypto.randomUUID()
const invalid = (message) => {
  throw Error(message || '备份内容不完整，未导入。')
}
const rawPhoto = ({ id, hash, type, width, height, size }) => ({ id, hash, type, width, height, size })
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
  const entries = await library.snapshot(async (tx) => {
    const heads = (await tx.list()).filter((item) => item.kind)
    return Promise.all(heads.map(async (head) => ({ ...(await tx.read(head.key)), opened: head.opened })))
  })
  if (!entries.length) throw Error('还没有可备份的作品或速记。')
  const zip = new JSZip()
  const assets = new Map()
  const items = entries.map(({ kind, bookId, value, cursor, opened, photos }) => {
    for (const photo of photos) assets.set(photo.hash, photo)
    return { kind, bookId, value, cursor, opened, photos: photos.map(rawPhoto) }
  })
  for (const [hash, photo] of assets) {
    const blob = await checkedPhoto(await library.readPhoto(photo), photo)
    zip.file('images/' + hash, await blob.arrayBuffer())
  }
  zip.file(manifest, JSON.stringify({ format: 'pinix-writing', version: 1, items }))
  const bytes = await zip.generateAsync({ type: 'uint8array' })
  return exported(
    await downloadBinaryFile(
      bytes,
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

function legacy(keys) {
  const books = JSON.parse(keys.writing_books || '[]')
  const notes = JSON.parse(keys.writing_notes || '[]')
  const rows = books.flatMap(fromBook)
  for (const note of notes) {
    const record = normalizeNote(note)
    if (!record) invalid('有速记缺少编号。')
    rows.push(makeEntry('note', { ...record, revision: record.revision || 1 }))
  }
  const warning = '导入作品、章节和速记。独立世界书、媒体库、助手记录与账号设置留在原处。'
  return {
    rows,
    warning: warning + (books.some((b) => !b.chapters.length) ? '空作品会建一个空白首章。' : ''),
  }
}
export function onDeviceLegacy() {
  return legacy({
    writing_books: localStorage.getItem('writing_books'),
    writing_notes: localStorage.getItem('writing_notes'),
  })
}
export function fromSubmission(draft, scope) {
  const { content, id } = draft
  const sourceKey = sha256HexOfText(JSON.stringify([scope, id]))
  return {
    rows: fromBook({
      id: uuid(),
      title: content.title || '未命名作品',
      sourceKey,
      sourceRevision: draft.revision || 0,
      chapters: content.chapters.map((c) => ({ id: c.id || uuid(), title: c.title, content: c.body })),
    }),
    warning: '仅复制投稿正文。原草稿、图片、来源和发布授权仍保留在原账号。',
  }
}

async function openArchive(file) {
  const bytes = await file.arrayBuffer()
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true })
  if (!zip.file(manifest)) {
    const { inspectWorkspaceBackup } = await import('../storage/workspaceBackupBundle')
    const result = await inspectWorkspaceBackup(bytes)
    if (!result.valid) invalid(result.errors.join('、'))
    const { keys } = JSON.parse(await zip.file('local-storage.json').async('string'))
    const selection = legacy(keys)
    selection.skipped = [...result.media.add, ...result.media.skip, ...result.media.overwrite].map(
      (asset) => asset.name || asset.title || asset.id,
    )
    const skipped = [...result.media.missingBinaryIds, ...result.media.unrestoreable]
    if (skipped.length) selection.warning += ' 备份缺少或无法读取的媒体编号为 ' + skipped.join('、')
    return selection
  }
  const payload = JSON.parse(await zip.file(manifest).async('string'))
  if (payload.format !== 'pinix-writing' || payload.version !== 1 || !Array.isArray(payload.items)) invalid()
  const rows = payload.items.map(({ kind, bookId, value, cursor, opened, photos }) => {
    let row
    if (!value || !Number.isSafeInteger(value.revision) || value.revision < 0 || !Array.isArray(photos))
      invalid()
    if (kind === 'chapter') row = chapter(value, bookId)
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
    return { ...row, cursor, opened, photos: photos.map(rawPhoto) }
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
    .filter((row) => row.kind !== 'chapter')
    .map((row) => {
      const ids = row.kind === 'book' ? row.value.chapterIds : []
      const chapters = ids.map((id) => byKey.get(chapterKey(row.id, id)))
      if (
        row.kind === 'book' &&
        (!ids.length || new Set(ids).size !== ids.length || chapters.includes(undefined))
      )
        invalid()
      const present = existing.find(
        (h) => row.key === h.key || (row.value.sourceKey && row.value.sourceKey === h.sourceKey),
      )
      return { row, chapters, present }
    })
  if (groups.reduce((total, g) => total + g.chapters.length + 1, 0) !== rows.length) invalid()
  if (!groups.length) invalid('没有找到作品或速记。')
  return groups
}

export async function acceptImport(groups, zip) {
  const selected = groups.flatMap((g) => [g.row, ...g.chapters])
  const originals = new Map()
  for (const row of selected) {
    for (const photo of row.photos) {
      if (originals.has(photo.hash)) continue
      const entry = zip?.file('images/' + photo.hash)
      if (!entry) invalid('找不到备份中的参考图。')
      const blob = new Blob([await entry.async('arraybuffer')], { type: photo.type })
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
      const unassigned = row.kind === 'note' && row.value.ideaBookId && !books.has(row.value.ideaBookId)
      await tx.save(unassigned ? { ...row, value: { ...row.value, ideaBookId: null } } : row, earlier)
    }
    return groups.length
  }, originals)
}
