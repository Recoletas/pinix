import { isNativePlatform } from '../../../platform/runtime'
import { exportBinaryDocument } from '../../../platform/files/mobileDocumentFiles'
import { exportLorebook, exportCard } from '@pinax/core/contracts/communityTavern'
import { api } from './session'

export async function saveFile(value, name, type = 'application/json') {
  const filename = name.replace(/[\\/:*?"<>|]+/gu, '_')
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  if (isNativePlatform()) {
    const result = await exportBinaryDocument(bytes, filename, type, { share: true })
    if (!result.ok && !result.canceled) throw result.error
    return
  }
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export async function exportTavern(view, person, format) {
  if (format === 'png') {
    const work = view.attribution.at(-1)
    const { png } = await api('/tavern/' + work.id + '/' + person.id + '.png?version=' + work.version)
    return saveFile(
      Uint8Array.from(atob(png), (c) => c.charCodeAt(0)),
      person.name + '.png',
      'image/png',
    )
  }
  if (format === 'lore') return saveFile(JSON.stringify(exportLorebook(view)), view.title + '-世界书.json')
  return saveFile(JSON.stringify(exportCard(view, person.id, format)), person.name + '-' + format + '.json')
}
