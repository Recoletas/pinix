import { findWorldOppositions } from '@pinax/core/memory/ledger/worldClaims'
import { channels, claimText, evidenceFor, keyOf } from './worldEvidence'
import { library, chapterKey } from './privateLibrary'
import { openWorld, readTarget } from './manuscriptWorld'
import { namesOf, relatedEntries } from './worldPassages'

const sentence = (s) => s.trim().replace(/[。！.!]$/u, '')
const clip = (text, n) =>
  text.length <= n ? text : text.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/u, '') + '…'

// Limit offline contradictions to paired ledger claims and exact opposite
// statements. Questions, dialogue, estimates and character traits need a reader.
function directConflict(claim, source, people) {
  const entry = people.get(claim.subjectKey)
  if (!entry || claim.polarity === 'negative') return
  const assertion = sentence(
    claim.predicate === '记载' ? claim.object : entry.name + claim.predicate + claim.object,
  )
  const name = namesOf(entry).find((n) => assertion.startsWith(n))
  if (!name) return
  const tail = assertion.slice(name.length)
  const opposites = [
    ['是', '不是'],
    ['有', '没有'],
    ['能', '不能'],
    ['在', '不在'],
  ]
  for (const [positive, negative] of opposites) {
    const a = tail.startsWith(positive) ? positive : tail.startsWith(negative) ? negative : ''
    if (!a || tail === a) continue
    const opposite = name + (a === positive ? negative : positive) + tail.slice(a.length)
    return source
      .split(/(?<=[。！？!?])|\n/u)
      .find((line) => sentence(line) === opposite)
      ?.trim()
  }
}

export async function selectedEvidence(world, matching) {
  const { entries, ctx } = world
  const related = relatedEntries(entries, ctx).filter((i) => i.rank > 0)
  const chosen = matching ?? related.map((i) => i.entry)
  if (!chosen.length) return { sources: [], issues: [] }
  const people = new Map(chosen.map((e) => [keyOf(world, e), e]))
  const { records, known } = await evidenceFor(world, chosen)
  const facts = records.filter((c) => c.authority === 'fact' && c.available)
  const sources = [],
    issues = []
  const add = (kind, description, passage) => {
    const source = { passage, payload: { kind, text: clip(description, 360) } }
    sources.push(source)
    return source
  }
  const pairs = findWorldOppositions(facts)
  for (const fact of facts) {
    const label = claimText(fact)
    const source = add(
      'fact',
      label.startsWith(fact.subjectLabel) ? label : fact.subjectLabel + ' · ' + label,
      fact.passage,
    )
    const target = people.get(fact.subjectKey)
    if (pairs.has(fact.id) && fact.polarity === 'negative') {
      issues.push({
        source,
        other: facts.find((item) => item.id === pairs.get(fact.id)),
      })
    }
    if (target && !chosen.some((e) => e !== target && namesOf(e).some((n) => namesOf(target).includes(n)))) {
      const quote = directConflict(fact, ctx.selected || ctx.paragraph, people)
      if (quote) issues.push({ source, quote })
    }
  }
  for (const item of known) {
    const actor = people.get(item.actorKey)
    const subject = item.claim.subjectKey === item.actorKey ? '' : item.claim.subjectLabel + ' · '
    add(
      'knowledge',
      actor.name + ' · ' + channels[item.channel] + ' · ' + subject + claimText(item.claim),
      item.passage,
    )
  }
  return { sources, issues }
}

// A quick note is never allowed to inherit the last opened book's context.
export async function assistantContext(row, selection) {
  if (row.kind === 'chapter') return openWorld(row, selection)
  return {
    target: { noteKey: row.key, noteRevision: row.value.revision, worldRevision: 0 },
    entries: [],
  }
}

// A reply may describe the selection as it was sent. Access to the book and
// every cited source must still be valid. Writes always require the live revision.
export function checkSelection(world, sources, { priorText = false } = {}) {
  return library.inspectWorld(async (tx) => {
    if (world.target.noteKey) {
      const saved = await tx.read(world.target.noteKey)
      if ((saved && !saved.value) || (!saved && world.target.noteRevision != null))
        throw Error('速记已移除，请重新选择。')
      if (!priorText && saved?.value?.revision !== world.target.noteRevision)
        throw Error('速记已改动，请重新打开助手。')
      return
    }
    const { chapter } = await readTarget(tx, world.target, { priorText })
    const revisions = new Map([[world.target.chapterId, chapter.value.revision]])
    for (const { passage } of sources) {
      const { chapterId, revision } = passage
      if (!revisions.has(chapterId)) {
        const row = await tx.read(chapterKey(world.target.bookId, chapterId))
        revisions.set(chapterId, row?.value?.revision)
      }
      if (revisions.get(chapterId) !== revision) throw Error('引用的原文已更新，请重新核对。')
    }
  })
}
