import { bookLookup } from '../src/services/writing/bookLookup'
import { openWorld } from '../src/services/writing/manuscriptWorld'
import { library } from '../src/services/writing/privateLibrary'
import { locationFor } from '../src/community/studio/public/locations'
import { exerciseLine } from './recording'

// Replay the two recorded model turns only. The tool loop, its access checks
// and the passage offsets all run against the current chapter on this device.
export async function locateEvidence(draft, router, signal) {
  const input = document.querySelector('[aria-label="章节正文"]')
  const path = locationFor(draft)
  const changed = () => !input?.isConnected || router.currentRoute.value.path !== path
  if (changed()) throw Error('请先复位，回到练习稿。')
  const chapter = await library.read(draft.key)
  const stale = () => changed() || input.value !== chapter.value.content
  if (stale()) throw Error('请等正文保存后再核对。')
  const world = await openWorld(chapter, { start: 0, end: 0 })
  const { lookup } = await bookLookup({ chapter, world, changed: stale, event() {} }, signal, async (history) =>
    history.length
      ? { text: exerciseLine.answer }
      : { calls: [{ id: 'recording', name: exerciseLine.tool, arguments: { query: exerciseLine.query } }] },
  )
  const hits = exerciseLine.quotes.map((quote) =>
    lookup.passages.find(({ match, excerpt }) => match.chapterId === chapter.id && excerpt === quote)?.match,
  )
  if (stale() || hits.some((hit) => !hit)) return false
  const from = hits[0].from
  const to = hits.at(-1).to
  // An intervening line or a new speaker can change the meaning even when
  // each individual quote still exists. Require the original exchange.
  if (input.value.slice(from, to) !== exerciseLine.quotes.join('\n')) return false
  input.focus({ preventScroll: true })
  input.setSelectionRange(from, to)
  input.revealCaret?.()
  return true
}
