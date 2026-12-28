// A textarea stops painting its selection when the question field takes focus.
// Measure the native text wrapping once and paint only the selected lines as a
// scrolling background. Keep a single manuscript control and the native IME.
export function measure(input, { start, end }) {
  const style = getComputedStyle(input)
  if (input.textRange) {
    const box = input.getBoundingClientRect()
    const height = parseFloat(style.lineHeight)
    const range = input.textRange(start, end)
    return Array.from(range.getClientRects(), rect => ({
      x: rect.left - box.left,
      y: rect.top - box.top + input.scrollTop - (height - rect.height) / 2,
      width: rect.width, height,
    }))
  }
  const mirror = document.createElement('div')
  const text = document.createTextNode(
    start === end && input.value.endsWith('\n') ? input.value + '\u200b' : input.value,
  )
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

// A streamed answer can take another line from the focused textarea.
// Only compensate if the caret was on-screen before the resize. Moving the
// selection or refocusing the field would disrupt an active IME composition.
export function keepCaretVisible(input) {
  let previous = input.clientHeight
  const observer = new ResizeObserver(() => {
    const height = input.clientHeight
    const before = previous
    previous = height
    if (height >= before || document.activeElement !== input || !height) return
    const end = input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd
    const top = input.scrollTop
    if (end === input.value.length && input.scrollHeight <= top + before + 1) {
      input.scrollTop = input.scrollHeight
      return
    }
    const [line] = measure(input, { start: end, end })
    if (!line) return
    const bottom = line.y + line.height - top
    if (bottom > height && bottom <= before + 1)
      input.scrollTop += Math.min(
        before - height,
        bottom - height + parseFloat(getComputedStyle(input).paddingBottom),
      )
  })
  observer.observe(input)
  return () => observer.disconnect()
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
