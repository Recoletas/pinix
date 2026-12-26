import { storyTimeMatch } from '@pinax/core/memory/ledger/storyInterval'
import { loadCalendarAt, normalizeStoryClock } from '@pinax/core/memory/ledger/worldCalendars'
import { passageUnitOf, validQuotedAnchor } from '@pinax/core/memory/ledger/manuscriptEvidence'
import { worldbookEntityKey } from '../project/knowledgeReadModel/identity'
import { listWorldStatements } from '@pinax/core/memory/ledger/worldClaims'
import { readCharacterKnowledge, recordKnowledgeEvent } from '../memory/ledger/knowledgeLedger'
import { library } from './privateLibrary'
import { readTarget } from './manuscriptWorld'
import { witnessedPassage } from './worldPassages'

export const channels = {
  witnessed: '亲眼看见',
  heard: '听说',
  inferred: '推断',
  'author-granted': '作者指定',
}
export const keyOf = (world, entry) => worldbookEntityKey(world.target.worldbookId, entry.id)

function requireResult(result) {
  if (!result.ok) throw Error(result.detail || '无法核对这条设定（' + result.reason + '）')
  if (result.incomplete) throw Error('见闻记录过多，无法完整核对。')
  return result
}

async function witness(db, world, { claimId, factVersionId }, { actorId, channel }) {
  const { ctx, entries } = world
  const actor = entries.find((e) => e.type === 'character' && e.id === actorId)
  if (!actor || !ctx.passage) throw Error('请从有原文的段落选择人物。')
  requireResult(
    await recordKnowledgeEvent(db, {
      scope: ctx.scope,
      commandId: crypto.randomUUID(),
      actorKey: keyOf(world, actor),
      actorLabel: actor.name,
      claimId,
      factVersionId,
      channel,
      passage: ctx.passage,
      storyAt: ctx.storyAt,
      storyClock: ctx.storyClock,
    }),
  )
}

export function recordWitness(world, claim, observer) {
  return library.editWorld(world.target, ({ tx }) =>
    witness(tx.db, world, { claimId: claim.id, factVersionId: claim.factVersionId }, observer),
  )
}

export async function recordLine(world, entry, { authority, text, actorId, channel }) {
  const { saveWorldStatement } = await import('./statementWriter')
  const { ctx, target } = world
  return library.editWorld(target, async ({ tx, row }) => {
    const { result } = requireResult(
      await saveWorldStatement(tx.db, {
        scope: ctx.scope,
        commandId: crypto.randomUUID(),
        authority,
        subjectKey: keyOf(world, entry),
        subjectLabel: entry.name,
        predicate: '记载',
        object: text.trim(),
        kind: entry.type === 'event' ? 'event' : 'relation',
        storyAt: ctx.storyAt,
        storyClock: authority === 'fact' && ctx.storyAt !== null ? ctx.storyClock : null,
        factPassage: authority === 'fact' ? ctx.passage : null,
      }),
    )
    if (ctx.passage) {
      row.value.claimSources ??= {}
      row.value.claimSources[result.claimId] = ctx.passage.manuscriptAnchor
    }
    if (actorId) await witness(tx.db, world, result, { actorId, channel })
  })
}

async function claimSource(tx, ctx, statement, sources) {
  const anchor = sources?.[statement.id]
  if (anchor) return anchor
  if (!statement.factVersionId) return
  const version = await tx.db.factVersions.get(statement.factVersionId)
  if (version?.scopeKey !== ctx.scopeKey) return
  for (const id of version.evidenceIds) {
    const evidence = await tx.db.evidenceSnapshots.get(id)
    if (evidence?.scopeKey === ctx.scopeKey && !evidence.tombstoneAt) {
      const match = passageUnitOf(evidence, ctx.scope.bookId)
      if (match) return match
    }
  }
}

export function claimText(claim) {
  return [
    claim.polarity === 'negative' ? '并非' : '',
    claim.predicate === '记载' ? '' : claim.predicate + ' · ',
    claim.object,
  ].join('')
}

async function statements(tx, ctx, keys, sources) {
  const result = requireResult(await listWorldStatements(tx.db, { scope: ctx.scope }))
  const clock = normalizeStoryClock(ctx.storyClock)
  const point = ctx.storyAt === null ? null : { ...clock, ordinal: ctx.storyAt, precision: 'moment' }
  const calendar = point && (await loadCalendarAt(tx.db, ctx.scopeKey, clock.timelineId))
  const records = []
  for (const claim of result.items) {
    if (
      claim.authority === 'historical' ||
      !(
        keys.has(claim.subjectKey) ||
        keys.has(claim.objectRef) ||
        claim.eventContext?.placeRefs.some((key) => keys.has(key)) ||
        claim.eventContext?.participants.some((p) => keys.has(p.entityRef))
      )
    )
      continue
    const anchor = await claimSource(tx, ctx, claim, sources)
    const passage = await witnessedPassage(tx, ctx, anchor)
    const time = storyTimeMatch(claim.validInterval, point, calendar)
    // Author can see other periods. Only currently evidenced records can be offered to a model.
    const available = Boolean(passage && (!point || time.match === 'inside' || !claim.validInterval))
    records.push({ ...claim, anchor, passage, available })
  }
  return records
}

async function characterViews(tx, ctx, actorKeys) {
  if (!actorKeys.length) return []
  // Core reads up to eight actors per query, including for crowd scenes.
  const actors = new Map()
  for (let i = 0; i < actorKeys.length; i += 8) {
    const batch = requireResult(
      await readCharacterKnowledge(tx.db, {
        scope: ctx.scope,
        actorKeys: actorKeys.slice(i, i + 8),
        storyAt: ctx.storyAt,
        storyClock: ctx.storyClock,
        includePassages: true,
      }),
    )
    for (const [key, view] of Object.entries(batch.actors)) actors.set(key, view)
  }
  const known = []
  for (const [actorKey, view] of actors) {
    for (const fact of view.facts) {
      // A known fact is not permission to include a later change in belief, a
      // later witness's quote, or a paragraph in another chapter or branch.
      for (const event of fact.history) {
        const source = event.passage
        if (event.kind !== 'known' || !source || !validQuotedAnchor(source.manuscriptAnchor, source.quote))
          continue
        const passage = await witnessedPassage(tx, ctx, source.manuscriptAnchor)
        if (!passage) continue
        known.push({ actorKey, claim: fact.claim, channel: event.channel, passage })
        break
      }
    }
  }
  return known
}

export function evidenceFor(world, entries) {
  const keys = new Set(entries.map((entry) => keyOf(world, entry)))
  const actors = entries.filter((entry) => entry.type === 'character').map((entry) => keyOf(world, entry))
  return library.inspectWorld(async (tx) => {
    const data = await readTarget(tx, world.target)
    const records = await statements(tx, world.ctx, keys, data.world?.value?.claimSources)
    const known = await characterViews(tx, world.ctx, actors)
    return { records, known }
  })
}
