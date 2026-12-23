// A textarea stops painting its selection when the question field takes focus.
// Measure the native text wrapping once and paint only the selected lines as a
// scrolling background. Keep one editable control, native IME and undo stack.
function measure(input, { start, end }) {
  const style = getComputedStyle(input)
  const mirror = document.createElement('div')
  const text = document.createTextNode(input.value)
  Object.assign(mirror.style, {
    position: 'fixed',
    visibility: 'hidden',
    pointerEvents: 'none',
    top: 0,
    left: 0,
    width: input.clientWidth + 'px',
    boxSizing: 'border-box',
  })
  for (const key of [
    'font',
    'lineHeight',
    'letterSpacing',
    'padding',
    'overflowWrap',
    'whiteSpace',
    'wordBreak',
    'lineBreak',
    'textAutospace',
    'textSpacingTrim',
    'tabSize',
  ]) {
    mirror.style[key] = style[key]
  }
  mirror.append(text)
  document.body.append(mirror)
  try {
    const range = new Range()
    range.setStart(text, start)
    range.setEnd(text, end)
    const height = parseFloat(style.lineHeight)
    return Array.from(range.getClientRects(), (rect) => ({
      x: rect.x,
      y: rect.y - (height - rect.height) / 2,
      width: rect.width,
      height,
    }))
  } finally {
    mirror.remove()
  }
}

export function selectionBand(input, range) {
  let lines
  const update = () => {
    lines = measure(input, range)
    const paint = 'linear-gradient(var(--marked-line),var(--marked-line))'
    const background = lines
      .filter((r) => r.width)
      .map(
        (r) => paint + ' ' + r.x + 'px ' + r.y + 'px / ' + r.width + 'px ' + r.height + 'px no-repeat local',
      )
    input.style.setProperty('--marked-range', background.join(','))
  }
  const observer = new ResizeObserver(update)
  observer.observe(input)
  return {
    reveal() {
      if (!lines) update()
      const first = lines[0],
        last = lines.at(-1)
      if (!first) return
      const bottom = last.y + last.height
      if (first.y < input.scrollTop || bottom > input.scrollTop + input.clientHeight)
        input.scrollTop = Math.max(0, first.y - first.height)
    },
    remove() {
      observer.disconnect()
      input.style.removeProperty('--marked-range')
    },
  }
}
