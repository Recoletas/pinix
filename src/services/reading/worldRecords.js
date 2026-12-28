import { visibleClues } from './readingClues'
import { visibleNameMarks } from './readingPositions'
import { uniquePeople } from './readingNames'
import { readThrough, joinRanges } from './deviceBooks'

const recordVersion = 1

export function worldProgress(state) {
  return state.world?.version === recordVersion ? state.world.done : []
}

function signature(c) {
  const pair = [c.subject, c.object]
  if (c.kind === 'alias') pair.sort()
  return JSON.stringify([
    c.kind,
    pair,
    c.kind === 'alias' ? '' : c.action,
    c.item,
    c.place,
    c.amount,
    c.status,
    c.sources.map((s) => s.offset),
  ])
}

export function commitChanges(state, result, id) {
  const world = (state.world ||= { version: recordVersion, done: [], changes: [], edits: [] })
  const keys = new Set(world.changes.map(signature))
  for (const [i, c] of result.changes.entries()) {
    if (keys.has(signature(c))) continue
    const row = { ...c, id: id + '/' + i }
    if (row.kind === 'identity' && row.status === '明示') {
      const old = world.changes.findLast(
        (p) =>
          p.kind === row.kind &&
          p.subject === row.subject &&
          p.revealed <= row.revealed &&
          p.status === '明示',
      )
      if (old) row.supersedes = old.id
    }
    world.changes.push(row)
    keys.add(signature(row))
  }
  world.done = joinRanges([...worldProgress(state), ...result.coverage])
  world.version = recordVersion
  world.revision = (world.revision || 0) + 1
}

// An edit is itself a disclosure. Keep older decisions when the reader rewinds.
export function decideChange(state, id, through, mode, value = '') {
  const world = state.world
  const row = world?.changes.find((c) => c.id === id)
  if (!row || through < row.revealed) throw Error('这条线索已变，请重新打开。')
  if (
    mode === 'merge' &&
    (row.kind !== 'alias' || ![row.subject, row.object].includes(value) || row.status !== '明示')
  )
    throw Error('请先核对称呼和原句。')
  if (mode === 'amend' && (!value.trim() || value.length > 32)) throw Error('请填写 32 字以内的更正。')
  const entry = { id, at: through, mode, value: value.trim() }
  world.edits.push(entry)
  world.revision++
}

const pairKey = ({ subject, object }) => JSON.stringify([subject, object].sort())
const inside = (spans, s) => spans.some(([a, b]) => a <= s.offset && s.end <= b)
const validAt = (c, end, spans) =>
  c.revealed <= end &&
  c.sources.every((s) => inside(spans, s)) &&
  c.via.every((link) => link.sources.every((s) => inside(spans, s)))

function decisionAt(edits, end) {
  const latest = new Map()
  for (const e of edits)
    if (e.at <= end && (!latest.has(e.id) || latest.get(e.id).at <= e.at)) latest.set(e.id, e)
  return latest
}

// Coalesce neighbouring quotes only inside one uninterrupted read interval.
export async function checkedSources(text, sources, spans, signal) {
  const good = new Set()
  const ordered = [...new Set(sources)].sort((a, b) => a.offset - b.offset)
  let area = 0
  for (let i = 0; i < ordered.length; ) {
    const first = ordered[i]
    while (area < spans.length && spans[area][1] <= first.offset) area++
    const range = spans[area]
    if (!range) break
    if (first.offset < range[0] || first.end > range[1]) {
      i++
      continue
    }
    let through = first.end,
      j = i + 1
    while (j < ordered.length && ordered[j].end <= Math.min(first.offset + 65536, range[1])) {
      through = Math.max(through, ordered[j].end)
      j++
    }
    signal?.throwIfAborted()
    const part = await text.slice(first.offset, through)
    signal?.throwIfAborted()
    for (; i < j; i++) {
      const item = ordered[i]
      if (part.slice(item.offset - first.offset, item.end - first.offset) === item.quote) good.add(item)
    }
  }
  return good
}

export async function projectWorld(text, book, state, end, signal, current = end) {
  const spans = readThrough(book.ranges, end)
  const clues = visibleClues(book, end, state?.owner)
  const hidden = new Set([...clues.values()].filter((c) => c.kind === 'hidden').map((c) => c.name))
  const world = state?.world
  const records = [],
    removed = [],
    merges = new Map(),
    ambiguous = new Set()
  if (!world) return { records, removed, merges, ambiguous }
  const edits = decisionAt(world.edits, end)
  const split = new Set()
  const veto = decisionAt(world.edits, current)
  const now = visibleClues(book, current, state?.owner)
  const candidates = world.changes.filter(
    (c) =>
      validAt(c, end, spans) &&
      ![c.subject, c.object, c.item, c.place, c.amount, ...c.via.map((l) => l.as)].some(
        (w) => hidden.has(w) || now.get(w)?.kind === 'hidden',
      ),
  )
  const proofs = (c) => [...c.sources, ...c.via.flatMap((l) => l.sources)]
  const exact = await checkedSources(text, candidates.flatMap(proofs), spans, signal)
  for (const c of candidates) {
    const edit = edits.get(c.id)
    if (edit?.mode === 'split') split.add(pairKey(c))
  }
  for (const c of candidates) {
    if (!proofs(c).every((s) => exact.has(s)) || edits.get(c.id) !== veto.get(c.id)) continue
    const edit = edits.get(c.id)
    const row = { ...c, edit, confirmed: ['accept', 'merge', 'amend'].includes(edit?.mode) }
    if (edit?.mode === 'amend') {
      row.origin = 'reader'
      if (c.kind === 'identity') row.object = edit.value
      else row.action = edit.value
    }
    if (edit?.mode === 'hide' || edit?.mode === 'split') {
      removed.push(row)
      continue
    }
    if (c.kind === 'alias') {
      if (split.has(pairKey(c))) continue
      if (edit?.mode === 'merge') {
        const alias = c.subject === edit.value ? c.object : c.subject
        const known = merges.get(alias)
        if (known && known.as !== edit.value) ambiguous.add(alias)
        else merges.set(alias, { name: alias, kind: 'person', as: edit.value, sources: c.sources, id: c.id })
      }
    }
    records.push(row)
  }
  for (const name of ambiguous) merges.delete(name)
  for (const [name, c] of merges) {
    const seen = new Set([name])
    let p = c
    while (merges.has(p.as) && !seen.has(p.as)) {
      seen.add(p.as)
      const parent = merges.get(p.as)
      p = { ...p, as: parent.as, sources: [...p.sources, ...parent.sources] }
    }
    if (seen.has(p.as) || ambiguous.has(p.as) || (clues.has(name) && clues.get(name).as !== p.as))
      ambiguous.add(name)
    else merges.set(name, p)
  }
  for (const name of ambiguous) merges.delete(name)
  records.sort((a, b) => a.revealed - b.revealed || a.sources.at(-1).offset - b.sources.at(-1).offset)
  return { records, removed, merges, ambiguous, revision: world.revision }
}

// Only confirmed fields that precede this batch can leave the device. Proof
// positions stay local, including those for a chain of approved aliases.
export async function knownPeople(text, book, state, end, signal, current = end) {
  const cards = new Map()
  const { records, merges, ambiguous } = await projectWorld(text, book, state, end, signal, current)
  const spans = readThrough(book.ranges, end)
  const add = (name, alias, identity, sources) => {
    const person = cards.get(name) || { name, aliases: [], identity: '', sources: [] }
    if (alias && !person.aliases.includes(alias)) person.aliases.push(alias)
    if (identity) person.identity = identity.length <= 10 ? identity : ''
    person.sources.push(...sources)
    cards.set(name, person)
  }
  const clues = visibleClues(book, end, state?.owner)
  const now = visibleClues(book, current, state?.owner)
  for (const clue of clues.values()) {
    if (
      now.get(clue.name) !== clue ||
      now.get(clue.as)?.kind === 'hidden' ||
      clue.kind !== 'person' ||
      clue.owner !== state.owner ||
      ambiguous.has(clue.name) ||
      clues.get(clue.as)?.kind === 'hidden'
    )
      continue
    const hits = [[clue.start, clue.end, clue.name]]
    if (clue.as) {
      if (!clue.peer) continue
      hits.push([...clue.peer, clue.as])
    }
    const sources = hits.map(([offset, end, quote]) => ({ offset, end, quote }))
    if (!sources.every((s) => inside(spans, s))) continue
    const raw = await Promise.all(sources.map((s) => text.slice(s.offset, s.end)))
    if (raw.every((w, i) => w === sources[i].quote))
      add(clue.as || clue.name, clue.as && clue.name, '', sources)
  }
  for (const c of merges.values()) add(c.as, c.name, '', c.sources)
  for (const c of records) {
    if (!c.confirmed || c.kind !== 'identity' || c.status !== '明示' || ambiguous.has(c.subject)) continue
    const alias = merges.get(c.subject)
    add(alias?.as || c.subject, '', c.object, [...c.sources, ...(alias?.sources || [])])
  }
  if (!cards.size) return []
  const marks = await visibleNameMarks(text, readThrough(book.ranges, current), signal)
  return uniquePeople([...cards.values()], marks)
}
