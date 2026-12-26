import { findChapterMarks } from '@pinax/core/domain/chapterDetector'
import {
  detectByteOrderMark,
  detectEncodingFromBytes,
  SOURCE_ENCODING_CANDIDATES,
} from '@pinax/core/domain/encodingDetector'

export const encodings = SOURCE_ENCODING_CANDIDATES
const pageBytes = 12 * 1024
const batchBytes = pageBytes * 16
const normalize = (text) => text.replace(/\r\n?/g, '\n')
const decoder = (encoding) => new TextDecoder(encoding, { fatal: true, ignoreBOM: true })

// A block starts and ends on a complete character. Keep CRLF and surrogate pairs
// together so a direct seek produces exactly the same string as a linear read.
function boundary(bytes, start, decode, final) {
  let end = Math.min(start + pageBytes, bytes.length)
  const last = end === bytes.length && final
  if (!last) {
    const utf16 = decode.encoding.startsWith('utf-16')
    const step = utf16 ? 2 : 1
    const lowByte = decode.encoding === 'utf-16le' ? 2 : 1
    for (let i = end; i > end - 2048 && i > start; i -= step) {
      if (bytes[i - lowByte] === 10 && (!utf16 || bytes[i - (3 - lowByte)] === 0)) {
        end = i
        break
      }
    }
  }
  for (let trim = 0; trim <= (last ? 0 : 4); trim++) {
    try {
      const part = decode.decode(bytes.subarray(start, end - trim))
      if (!last && part.endsWith('\r')) continue
      return { end: end - trim, text: normalize(part) }
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
    }
  }
  throw Error('有文字无法按当前编码读取，请选择正确的编码。')
}

export function probeText(bytes, total) {
  const bom = detectByteOrderMark(bytes)
  const { encoding, confidence } = detectEncodingFromBytes(bytes, { includeText: false })
  if (bom || total === bytes.length || encoding.startsWith('utf-16')) return { encoding, confidence }
  // An incomplete UTF-8 character at the sample edge can otherwise win a wrong legacy encoding.
  try {
    decoder('utf-8').decode(bytes, { stream: true })
    return { encoding: 'utf-8', confidence: 'high' }
  } catch {
    return { encoding, confidence }
  }
}

export function textSample(bytes, encoding) {
  const text = new TextDecoder(encoding).decode(bytes, { stream: true })
  return normalize(text).slice(0, 3000)
}

export async function indexText({ read, size }, encoding, { signal, progress, copy } = {}) {
  const decode = decoder(encoding)
  const blocks = [],
    chapters = []
  let carry = new Uint8Array(0),
    length = 0,
    partial = false,
    visible = false
  for (let pos = 0; pos < size; pos += batchBytes) {
    signal?.throwIfAborted()
    const count = Math.min(batchBytes, size - pos)
    const input = await read(pos, count)
    if (input.length !== count) throw Error('原文件没有读完，请重新选择。')
    await copy?.(input)
    const base = pos - carry.length
    const bytes = new Uint8Array(input.length + carry.length)
    bytes.set(carry)
    bytes.set(input, carry.length)
    let start = pos ? 0 : detectByteOrderMark(bytes)?.bomLength || 0
    const final = pos + count === size
    while (start < bytes.length && (final || bytes.length - start >= pageBytes)) {
      const { end, text } = boundary(bytes, start, decode, final)
      if (text.includes('\0')) throw Error('文件不像纯文本，请检查文件类型或编码。')
      if (text.trim()) visible = true
      const lastLine = text.lastIndexOf('\n')
      for (const mark of findChapterMarks(text)) {
        if (partial && mark.offset === 0) continue
        if ((!final || end < bytes.length) && mark.offset > lastLine) continue
        chapters.push({ offset: length + mark.offset, title: mark.line })
      }
      blocks.push({ byte: base + start, start: length, partial })
      partial = !text.endsWith('\n')
      length += text.length
      start = end
    }
    carry = bytes.slice(start)
    progress?.((pos + count) / size)
  }
  if (!visible) throw Error('文件里没有可以阅读的文字。')
  return { length, size, blocks, chapters, encoding }
}

export function atOffset(items, offset, key = 'offset') {
  let lo = 0,
    hi = items.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (items[mid][key] <= offset) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

export function openText(source, index) {
  const { blocks, length, chapters, size, encoding } = index
  const decode = decoder(encoding)
  async function readBlocks(i, n) {
    const from = blocks[i].byte
    const to = blocks[i + n]?.byte ?? size
    const bytes = await source.read(from, to - from)
    if (bytes.length !== to - from) throw Error('本机书籍不完整，请重新导入。')
    return normalize(decode.decode(bytes))
  }
  const locate = (offset) => atOffset(blocks, Math.min(length, offset), 'start')
  // The same normalized UTF-16 offsets as lines(), including fragments of a long paragraph.
  async function slice(start, end) {
    const i = locate(start)
    const text = await readBlocks(i, locate(end - 1) - i + 1)
    return text.slice(start - blocks[i].start, end - blocks[i].start)
  }
  async function lines(i) {
    const { start, partial } = blocks[i]
    const text = await readBlocks(i, 1)
    const rows = []
    let offset = start,
      heading = Math.max(0, atOffset(chapters, start))
    for (const line of text.split('\n')) {
      if (offset === start + text.length) break
      while (chapters[heading]?.offset < offset) heading++
      rows.push({
        offset,
        line,
        heading: chapters[heading]?.offset === offset,
        continued: partial && offset === start,
      })
      offset += line.length + 1
    }
    return rows
  }
  // Search and bookmark recovery share a streaming scan. A match belongs to
  // the first batch that contains its end, even if it straddles two batches.
  async function* batches(overlap, signal) {
    let carry = ''
    for (let i = 0; i < blocks.length; i += 12) {
      signal?.throwIfAborted()
      const text = carry + (await readBlocks(i, 12))
      yield { text, base: blocks[i].start - carry.length, skip: carry.length }
      carry = text.slice(-overlap)
    }
  }
  async function* search(query, signal) {
    if (!query) return
    for await (const { text, base, skip } of batches(Math.max(24, query.length - 1), signal)) {
      for (
        let at = text.indexOf(query, Math.max(0, skip - query.length + 1));
        at >= 0;
        at = text.indexOf(query, at + 1)
      ) {
        signal?.throwIfAborted()
        yield { offset: base + at, snippet: text.slice(Math.max(0, at - 20), at + query.length + 36) }
      }
    }
  }
  async function relocate(points, signal) {
    const needles = points.map((p) => p.before + p.snippet + p.after)
    const found = new Map()
    let overlap = 1
    for (const key of needles)
      if (key) {
        found.set(key, undefined)
        overlap = Math.max(overlap, key.length)
      }
    for await (const { text, base, skip } of batches(overlap, signal)) {
      for (const [key, last] of found) {
        if (last === null) continue
        const at = text.indexOf(key, Math.max(0, skip - key.length + 1))
        if (at >= 0) found.set(key, last !== undefined || text.indexOf(key, at + 1) >= 0 ? null : base + at)
      }
    }
    return needles.map((key, i) => {
      const hit = found.get(key)
      return hit == null ? null : hit + points[i].before.length
    })
  }
  return { ...index, locate, lines, slice, search, relocate }
}
