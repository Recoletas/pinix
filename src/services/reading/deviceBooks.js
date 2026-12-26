import { readingFiles } from '../../platform/storage/readingFiles'
import { sha256HexOfText } from '../storage/backupHash'
import { indexText, openText, atOffset } from './textIndex'

export const devicePath = (id) => '/local-read/' + encodeURIComponent(id)
export const deviceShelf = readingFiles
export const chapterAt = (chapters, position) => chapters[atOffset(chapters, position)]
export const percent = (at, total) => Math.max(0, Math.min(100, Math.round((at * 100) / total)))
export const fileTitle = (file) => file.name.replace(/\.(txt|md|markdown)$/i, '').trim() || file.name

export async function importDeviceBook(file, encoding, { signal, progress, generatedBy }) {
  if (!file.size) throw Error('文件是空的。')
  const id = crypto.randomUUID()
  return readingFiles.stage(id, file, async (source, append) => {
    // Fixed-size input chunks give the same fingerprint regardless of file name,
    // chosen encoding or chapter boundaries. No second whole-file arrayBuffer().
    const digests = []
    const index = await indexText(source, encoding, {
      signal,
      progress,
      async copy(bytes) {
        const hash = await crypto.subtle.digest('SHA-256', bytes)
        digests.push(String.fromCharCode(...new Uint8Array(hash)))
        await append?.(bytes)
      },
    })
    const info = {
      id,
      fingerprint: sha256HexOfText(digests.join('')),
      title: fileTitle(file),
      ...(generatedBy && { generatedBy }),
      length: index.length,
      added: Date.now(),
      opened: 0,
      prefs: {},
      marks: [],
    }
    return { info, index, signal }
  })
}

export async function readDeviceBook(id) {
  const { info, source, index } = await readingFiles.open(id)
  return { info, text: openText(source, index) }
}

// Spans are disjoint, ordered, half-open. A new visit never fills a skipped chapter.
export function readThrough(ranges = [], end = Infinity) {
  return ranges.filter(([a]) => a < end).map(([a, b]) => [a, Math.min(b, end)])
}

export function joinRanges(ranges) {
  const merged = []
  for (const [a, b] of ranges.slice().sort((x, y) => x[0] - y[0])) {
    const last = merged.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  return merged
}

export function recordReading(book, start, end) {
  return readingFiles.change(
    book.id,
    ({ ranges = [] }) => {
      return { ranges: joinRanges([...ranges, [start, end]]) }
    },
    book.version
  )
}

async function verifyReading(old, text, signal) {
  const { info } = old
  const ranges = []
  for (const [a, b] of info.ranges || []) {
    if (b > text.length) continue
    let i = a
    while (i < b) {
      signal.throwIfAborted()
      const end = Math.min(b, i + 65536)
      if ((await old.text.slice(i, end)) !== (await text.slice(i, end))) break
      i = end
    }
    if (i === b) ranges.push([a, b])
  }
  const kept = (start, end) => ranges.some(([a, b]) => a <= start && end <= b)
  const clues = (info.clues || []).filter((c) => kept(c.start, c.end) && (!c.peer || kept(...c.peer)))
  return { ranges, clues, version: (info.version || 0) + 1 }
}

// A reader may have picked the wrong encoding. Never transplant bookmarks
// onto arbitrary lines of the newly decoded text.
export async function reindex(book, encoding, locations, signal) {
  const { id, version } = book
  const { source, info, index: previous } = await readingFiles.open(id)
  const index = await indexText(source, encoding, { signal })
  const text = openText(source, index)
  const reading = await verifyReading({ info, text: openText(source, previous) }, text, signal)
  const offsets = await text.relocate(locations, signal)
  const mapped = offsets.map((offset, i) =>
    offset === null
      ? null
      : {
          ...locations[i],
          offset,
          chapter: chapterAt(index.chapters, offset)?.title,
        }
  )
  return {
    text,
    mapped,
    reading,
    async save(changes) {
      signal.throwIfAborted()
      await readingFiles.replaceIndex(id, index, { ...changes, ...reading, length: index.length }, version)
    },
  }
}
