import { library, makeEntry, chapterKey } from '../../src/services/writing/privateLibrary'
import { documentForText } from '../../src/services/writing/manuscriptText'

// Compiled exclusively into the .imeprobe application. Both editors start with the very same IDs.
const sample = [
  '“门开了。”\n\n“门开了。”\n\n门外是昨晚的雨，台阶上有一排倒着的脚印。',
  ...Array.from(
    { length: 15 },
    (_, i) =>
      '第' + (i + 1) + '趟船离岸。她在纸上写：“天亮以前，谁也别去接那封信。”风从门缝里钻进来，吹翻了砚台。',
  ),
].join('\n\n')
export async function seed(reset = false) {
  if (!reset && (await library.list()).length) return
  const chapters = [sample, '对岸传来两声钟响。'].map((content, i) => {
    const editorDocument = documentForText(content)
    editorDocument.content[0].attrs.sceneId = 'quay'
    return { id: i ? 'next' : 'first', title: i ? '对岸' : '抵达', content, editorDocument, revision: 1 }
  })
  await library.importRecords(async (tx) => {
    for (const id of ['plain', 'rich']) {
      const book = makeEntry('book', { id, title: '输入样稿', revision: 1, chapterIds: ['first', 'next'] })
      await tx.save(book, await tx.read(book.key))
      for (const c of chapters) {
        await tx.save(makeEntry('chapter', { ...c, bookId: id }, id), await tx.read(chapterKey(id, c.id)))
      }
    }
  })
}

export const events = []
export async function report() {
  const chapters = []
  for (const head of await library.list()) {
    if (head.kind !== 'chapter') continue
    const { value, cursor } = await library.read(head.key)
    chapters.push({
      bookId: head.bookId,
      chapter: head.id,
      length: value.content.length,
      revision: value.revision,
      cursor,
      units: value.editorDocument.content.map((u) => ({
        unit: u.attrs.unitId,
        scene: u.attrs.sceneId,
        nodes: u.content.map((n) => n.attrs.nodeId),
      })),
    })
  }
  return { webview: navigator.userAgent, chapters, events }
}
