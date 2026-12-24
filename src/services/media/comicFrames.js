import { getDefaultComicPanelFrame } from '@pinax/core/media/comicLayout'

export function comicFrames(count, shots, refs = []) {
  const layout = count === 6 ? 'page-6' : 'strip-4'
  const panels = Array.from({ length: count }, (_, index) => {
    const order = index + 1
    const frame = getDefaultComicPanelFrame(layout, order, count)
    if (count === 2) {
      // Use the top and bottom row boundaries of the existing four-panel preset.
      const left = getDefaultComicPanelFrame(layout, 1 + index * 2, 4)
      const right = getDefaultComicPanelFrame(layout, 2 + index * 2, 4)
      frame.points = [left.points[0], right.points[1], right.points[2], left.points[3]]
    }
    const shot = shots?.[index]
    return {
      order,
      frame,
      visual: shot?.visual.trim() || '',
      continuityRefs: refs,
      dialogue: shot?.dialogue,
      caption: shot?.caption,
      direction: shot?.direction,
    }
  })
  return { layout, panels }
}
