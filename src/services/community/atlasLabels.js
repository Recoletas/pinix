// The paper compass uses three rows and columns. When panning, move labels
// at the rim just far enough inwards to keep adjacent targets separate.
function slots(points, axis, size, span, anchor) {
  const values = [...new Set(points.map((p) => p[axis]))].sort((a, b) => a - b)
  let next = 0
  const result = new Map()
  for (const [i, value] of values.entries()) {
    const last = size - (values.length - i) * span
    const start = Math.min(last, Math.max(next, value - anchor))
    result.set(value, start)
    next = start + span
  }
  return result
}

function compass(points, width, height) {
  const w = Math.floor(width / 4)
  const cols = slots(points, 'x', width, w, w / 2)
  const rows = slots(points, 'y', height, 54, 16)
  const groups = []
  for (const { object, x, y } of points) {
    const group = groups.find((g) => g.x === x && g.y === y)
    if (group) group.items.push(object)
    else groups.push({ x, y, w, top: rows.get(y), left: cols.get(x), items: [object] })
  }
  return groups
}

// Coordinates always stay on the drawing. Pack the text boxes around the
// points, in priority order, before merging overlapping touch targets.
export function arrangeLabels(points, width, height, selected, previous = [], paper = false) {
  // Once points coalesce, let them separate by another few pixels before
  // splitting the label. A small pinch near the boundary should not flicker.
  const joined = new Map()
  for (const group of previous)
    for (const place of group.items.slice(1)) joined.set(place.id, group.items[0].id)
  const groups = []
  const visible = points.filter(({ x, y }) => x >= 0 && y >= 0 && x <= width && y <= height)
  const active = visible.findIndex((p) => p.object.id === selected)
  if (active > 0) visible.unshift(...visible.splice(active, 1))
  if (paper) return compass(visible, width, height)
  for (const { object, x, y, size } of visible) {
    // Keep at least one side of every point available, even at the
    // midpoint of a narrow sheet. Crowded labels can then share a target.
    const w = Math.min(size, Math.floor(width / 2) - 22)
    const top = Math.max(0, Math.min(height - 44, y - 22))
    const left = x - w - 19
    const right = x + 19
    const candidates = object.x < 40 ? [left, right] : [right, left]
    const collides = (l) =>
      groups.find((g) => top < g.top + 45 && top + 45 > g.top && l < g.left + g.w + 4 && l + w + 4 > g.left)
    const options = candidates.filter((l) => l >= 3 && l + w <= width - 3)
    const near = groups.find((g) => {
      const margin = joined.get(object.id) === g.items[0].id ? 5 : 0
      return Math.abs(x - g.x) < 19 + margin && Math.abs(y - g.y) < 20 + margin
    })
    const position =
      options.find(
        (l) =>
          !collides(l) &&
          !visible.some(
            (p) => p.object !== object && p.x >= l - 7 && p.x <= l + w + 7 && Math.abs(p.y - top - 22) < 21,
          ),
      ) ?? options.find((l) => !collides(l))
    const group = near || (position == null && collides(options[0]))
    if (group) group.items.push(object)
    else groups.push({ x, y, w, top, left: position, items: [object] })
  }
  for (const group of groups) {
    if (group.items.length === 1 || group.items[0].id === selected) continue
    const width = 42 + String(group.items.length).length * 7
    if (group.left < group.x) group.left += Math.max(0, group.w - width)
    group.w = Math.min(group.w, width)
  }
  return groups
}
