import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { fandomKey, fandomName } from './fandoms.mjs'

import { ties } from '../shared/publicConnections.js'
export { parts, ties } from '../shared/publicConnections.js'
export const plots = {
  continuation: '续写',
  parallel_pov: '另一视角',
  divergence: '情节改写',
  scene_art: '场景插画',
  analysis: '伏笔考据',
}
export const isCentral = (e) => e.role !== 'cameo'
const identity = (...fields) => sha256HexOfText(JSON.stringify(fields))

export function plotKind({ kind, mode }) {
  if (['illustration', 'comic'].includes(kind)) return 'scene_art'
  if (kind === 'analysis') return 'analysis'
  if (!['side_story', 'fanfic_serial'].includes(kind)) return ''
  return { viewpoint: 'parallel_pov', alternative: 'divergence' }[mode] || 'continuation'
}

// Local object IDs are meaningful only against the base edition. Public identity
// is scoped to a fandom, or to the original work for an author's own characters.
export function bindings({ people = [], themes = [], relationships = [] }, world) {
  return [
    ...people.map(({ name, role, fandom, object, at }) => {
      const circle = fandom ? fandomName(fandom) : ''
      const id = identity('person', circle ? fandomKey(circle) : '', circle ? '' : world, fandomKey(name))
      return { id, kind: 'person', name, role, fandom: circle, object, at }
    }),
    ...themes.map(({ name, at }) => ({ id: identity('theme', fandomKey(name)), kind: 'theme', name, at })),
    ...relationships.map(({ type, participants, directed, at }) => ({
      kind: 'relationship',
      type,
      participants,
      directed,
      at,
    })),
  ]
}

export function relationship({ type, participants, directed }, people) {
  const cast = participants.map((i) => people[i])
  if (cast.some((e) => !e)) return
  const ids = cast.map((e) => e.id)
  if (new Set(ids).size !== ids.length) return
  const id = identity(type, directed, directed ? ids : [...ids].sort())
  return {
    kind: 'relationship',
    id,
    name: cast.map((p) => p.name).join(directed ? ' → ' : ' 与 ') + ' · ' + ties[type],
    directed,
    type,
    participants: ids,
    role: cast.some((e) => !isCentral(e)) ? 'cameo' : null,
  }
}

export function projectEntities(entries, visible, unlocked, safeName, onPair) {
  const publicItems = []
  const exposed = []
  for (const [i, e] of entries.entries()) {
    if (e.at && !unlocked(e.at)) continue
    if (e.kind === 'relationship') {
      const pair = relationship(e, exposed)
      if (pair) {
        publicItems.push(pair)
        onPair?.(e)
      }
      continue
    }
    if ((e.object && !visible.has(e.object)) || !safeName(e.name)) continue
    const { id, kind, name, fandom, role } = e
    const item = { id, kind, name, fandom, role }
    exposed[i] = item
    publicItems.push(item)
  }
  return publicItems
}
