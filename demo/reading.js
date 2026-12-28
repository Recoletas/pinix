import { readKey } from '../community/content.mjs'
import { editionData } from '../src/community/shell/runtime/offlineEditions'
import { sampleProgress, refresh, samples } from '../src/community/shell/runtime/session'
import { readingScope, temporary } from '../src/community/shell/runtime/scope'
import { devicePath, deviceShelf, importDeviceBook } from '../src/services/reading/deviceBooks'

export const novel = import.meta.env.DEMO_NOVEL
export const primary = novel ? 'folio-lotm' : 'classic-pass'
export const readPath = novel ? '/read/folio-lotm/ch1' : '/read/classic-pass/road'
let catalogue
export async function edition(id) {
  catalogue ??= editionData()
  const item = (await catalogue).find((row) => row.id === id)
  if (!item) throw Error('这本书不在当前选读包内。')
  return item
}

// Only the preview sampler sees the exercise cut-off. The actual reading
// ledger still owns every write, including when someone follows a citation.
let undo
export async function restoreTrial() {
  if (!undo) return
  undo()
  undo = null
  await refresh()
}
export async function showArchive(map) {
  const work = await edition(map ? 'classic-pass' : primary)
  const reader = await samples()
  const original = { ...reader }
  const view = { ...sampleProgress }
  const end = work.id === 'classic-pass' ? 3 : 5
  for (const [i, ch] of work.chapters.entries()) {
    const key = readKey(work, ch.id)
    if (i < end) view[key] = Date.now() - (end - i) * 1000
    else delete view[key]
  }
  const range = 'pinix.range:' + readingScope() + ':' + temporary.value + ':' + work.id
  const previous = sessionStorage.getItem(range)
  sessionStorage.removeItem(range)
  undo = () => {
    Object.assign(reader, original)
    if (previous == null) sessionStorage.removeItem(range)
    else sessionStorage.setItem(range, previous)
  }
  reader.sampler = (_, ...args) => original.sampler(view, ...args)
  reader.sampleArchive = (_, ...args) => original.sampleArchive(view, ...args)
  await refresh()
}

export async function exerciseBook() {
  const work = await edition(primary)
  // A distinct file signature separates this exercise from a reader's own novel.
  const label = work.title + ' · 演示副本'
  const source = work.chapters
    .map((ch, i) => (/^第.+章/.test(ch.title) ? ch.title : '第' + (i + 1) + '章 ' + ch.title) + '\n' + ch.body)
    .join('\n\n')
  const file = new File([label + '\n\n' + source], label + '.txt', { type: 'text/plain' })
  const { signal } = new AbortController()
  const info = await importDeviceBook(file, 'utf-8', { signal })
  if (info.title === label && !info.ranges && !info.position) {
    const { index } = await deviceShelf.open(info.id)
    const end = index.chapters[2]?.offset || index.length
    await deviceShelf.change(
      info.id,
      {
        ranges: [[0, end]],
        position: { offset: Math.max(0, end - 240) },
      },
      info.version,
    )
  }
  return { path: devicePath(info.id), state: { bookWorld: true } }
}
