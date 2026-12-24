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
  const info = await readingFiles.info(id)
  if (!info) throw Error('本书已从本机移除。')
  const { source, index } = await readingFiles.open(id)
  return { info, text: openText(source, index) }
}

// A reader may have picked the wrong encoding. Never transplant bookmarks
// onto arbitrary lines of the newly decoded text.
export async function reindex(id, encoding, locations, signal) {
  const { source } = await readingFiles.open(id)
  const index = await indexText(source, encoding, { signal })
  const text = openText(source, index)
  const offsets = await text.relocate(locations, signal)
  const mapped = offsets.map((offset, i) =>
    offset === null
      ? null
      : {
          ...locations[i],
          offset,
          chapter: chapterAt(index.chapters, offset)?.title,
        },
  )
  return {
    text,
    mapped,
    async save(changes) {
      signal.throwIfAborted()
      await readingFiles.replaceIndex(id, index, { ...changes, length: index.length })
    },
  }
}
