import { ties } from '../../../shared/publicConnections.js'

// Only links whose endpoints survived the edition/chapter projection exist here.
// knownBy is knowledge, never an edge. An event stays a node in its own right.
export function worldGraph(
  { objects, observations = [], facts = [], ties: groups = [], comic, pictures = [] },
  mentions = [],
) {
  const byId = new Map(objects.map((o) => [o.id, o]))
  const nearby = new Map()
  const edges = []
  function add(a, b, detail = {}) {
    if (!byId.has(a) || !byId.has(b) || a === b) return
    // A chapter's first mention isn't necessarily evidence for the link.
    const edge = { a, b, ...detail }
    if (edge.at && edge.paragraph == null) {
      const links = (p) => p.links.includes(a) && p.links.includes(b)
      const panel = comic?.chapter === edge.at && comic.panels.find(links)
      const event = [byId.get(a), byId.get(b)].find((o) => o.kind === 'event' && o.at === edge.at)
      edge.paragraph =
        panel?.paragraph ??
        pictures.find((p) => p.chapter === edge.at && p.quote && links(p))?.after ??
        event?.passages?.find((p) => p.chapter === edge.at)?.paragraph
    }
    if (!nearby.has(a)) nearby.set(a, new Map())
    if (!nearby.has(b)) nearby.set(b, new Map())
    const pairs = nearby.get(a)
    const previous = pairs.get(b)
    if (previous) {
      if (
        (edge.text || edge.label) &&
        (edge.mention ||
          !previous.evidence.some(
            (e) =>
              e.label === edge.label &&
              e.text === edge.text &&
              e.at === edge.at &&
              e.paragraph === edge.paragraph &&
              (!edge.directed || e.a === a),
          ))
      )
        previous.evidence.push(edge)
      return
    }
    const line = { a, b, evidence: [edge] }
    pairs.set(b, line)
    nearby.get(b).set(a, line)
    edges.push(line)
  }
  // A reader's evidence and a literal match can coexist on the same pair.
  // bookWorld has already grouped literal matches by pair and paragraph.
  for (const { a, b, ...evidence } of observations) add(a, b, evidence)
  for (const { a, b, ...evidence } of mentions) add(a, b, { ...evidence, label: '同段提及', mention: true })
  for (const { members, type, directed, at } of groups) {
    const label = ties[type]
    if (members.some((id) => !byId.has(id))) continue
    if (members.length === 2) add(...members, { label, directed, at })
    else {
      // A group bond is not N*(N-1)/2 pairwise claims.
      const id = Symbol(label)
      byId.set(id, {
        id,
        kind: 'group',
        name: label,
        at,
        text: members.map((k) => byId.get(k).name).join('、'),
      })
      for (const key of members) add(id, key, { at })
    }
  }
  for (const f of facts)
    if (f.object) add(f.subject, f.object, { text: f.text, at: f.at, paragraph: f.paragraph, directed: true })
  for (const o of objects)
    for (const id of o.related || []) {
      const other = byId.get(id)
      const event = [o, other].find((v) => v?.kind === 'event')
      add(o.id, id, event ? { at: event.at, text: event.text } : undefined)
    }
  if (!edges.length) return
  const rank = (o) => Number(o.kind === 'person')
  const nodes = objects
    .filter((o) => nearby.has(o.id))
    .sort((a, b) => rank(b) - rank(a) || nearby.get(b.id).size - nearby.get(a.id).size)
  return { byId, nodes, nearby, edges }
}

// Project existing pairs, never turn a common event or membership into a new bond.
export function castGraph(graph) {
  if (!graph) return
  const { byId } = graph
  const edges = graph.edges.filter(
    ({ a, b }) => byId.get(a).kind === 'person' && byId.get(b).kind === 'person',
  )
  if (!edges.length) return
  const nearby = new Map()
  for (const edge of edges) {
    for (const [from, to] of [
      [edge.a, edge.b],
      [edge.b, edge.a],
    ]) {
      if (!nearby.has(from)) nearby.set(from, new Map())
      nearby.get(from).set(to, edge)
    }
  }
  const nodes = graph.nodes
    .filter((o) => nearby.has(o.id))
    .sort((a, b) => nearby.get(b.id).size - nearby.get(a.id).size)
  return { byId, nodes, nearby, edges }
}

// Opening a person from an event resolves that event first, then the
// chapter of the selected passage. A manual change of view has no such bias.
export function evidenceFrom(graph, actor, entry, chapter) {
  const neighbours = graph.nearby.get(actor)
  const direct = neighbours.get(entry?.id)
  const edge =
    direct || [...neighbours.values()].find((pair) => chapter && pair.evidence.some((e) => e.at === chapter))
  if (edge)
    return {
      a: edge.a,
      b: edge.b,
      page: Math.max(
        0,
        edge.evidence.findIndex((e) => e.at === chapter),
      ),
    }
}

// Keep a small phone neighbourhood. Include direct neighbours before filling
// free positions with their neighbours. Disconnected groups use the directory.
export function neighbourhood(graph, id, direct = false, focusLine, size = 7) {
  const order = new Map([[id, null]])
  for (const from of order.keys()) {
    const adjacent = [...graph.nearby.get(from).keys()]
    if (id === from && focusLine && adjacent.length >= size) {
      const key = focusLine.a === id ? focusLine.b : focusLine.a
      if (adjacent.includes(key)) order.set(key, from)
    }
    for (const key of adjacent) {
      if (order.size === size) break
      if (!order.has(key)) order.set(key, from)
    }
    if (direct || order.size === size) break
  }
  const ring = [...order.keys()].slice(1)
  // Neighbours of the same branch occupy adjacent positions on the ring.
  const sequence = []
  function arrange(parent) {
    for (const key of ring)
      if (order.get(key) === parent) {
        sequence.push(key)
        arrange(key)
      }
  }
  arrange(id)
  const n = sequence.length
  const positions = new Map([
    [id, n === 1 ? [0.22, 0.43] : n === 2 ? [0.5, 0.23] : [0.5, n === 3 ? 0.505 : n === 6 ? 0.5 : 0.46]],
  ])
  sequence.forEach((key, i) => {
    const theta = Math.PI * (n % 2 ? -0.5 : n === 4 ? 0.25 : 0) + (i * 2 * Math.PI) / n
    const point =
      n === 1
        ? [0.78, 0.43]
        : n === 2
          ? [i ? 0.76 : 0.24, 0.73]
          : n === 6
            ? [
                [0.84, 0.8],
                [0.5, 0.85],
                [0.16, 0.8],
                [0.16, 0.17],
                [0.5, 0.12],
                [0.84, 0.17],
              ][i]
            : n === 3
              ? [
                  [0.5, 0.13],
                  [0.81, 0.8],
                  [0.19, 0.8],
                ][i]
              : [
                  0.5 + (n === 4 ? 0.44 : 0.36) * Math.cos(theta),
                  0.48 + (n === 4 ? 0.43 : 0.335) * Math.sin(theta),
                ]
    positions.set(key, point)
  })
  // Leave out chords that would run through the focus node. Each
  // connection remains reachable by selecting one of its endpoints.
  const lines = graph.edges.filter(({ a, b }) => {
    if (!order.has(a) || !order.has(b)) return false
    if (a === id || b === id) return true
    if (direct) return false
    const steps = Math.abs(sequence.indexOf(a) - sequence.indexOf(b))
    return steps === 1 || steps === n - 1
  })
  return { positions, lines }
}
