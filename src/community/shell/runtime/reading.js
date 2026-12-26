import { readKey } from '../../../../community/content.mjs'
import { preview } from './scope'
import { api, samples, sampleProgress, refresh } from './session'

export async function readArchive(work, chapter, signal) {
  if (preview.value) {
    const { sampleArchive } = await samples()
    return sampleArchive(sampleProgress, work.id, work.version, chapter)
  }
  const query = new URLSearchParams({ version: work.version, chapter, include: 'works' })
  return api('/archive/' + encodeURIComponent(work.id) + '?' + query, undefined, signal)
}
export async function readChapter(id, chapter, version, signal) {
  if (preview.value) return (await samples()).sampler(sampleProgress, id, chapter)
  const params = new URLSearchParams({ chapter: chapter || '', version: version || '' })
  return api('/read/' + encodeURIComponent(id) + '?' + params, undefined, signal)
}
export async function finish(row, sample) {
  if (!row) return
  if (preview.value) {
    sampleProgress[readKey(row, row.chapter)] = Date.now()
    localStorage.setItem('pinix.trial', JSON.stringify(sampleProgress))
  } else await api('/progress', { id: row.id, version: row.version, chapter: row.chapter, sample })
  await refresh()
}
