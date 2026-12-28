// All offsets are measured in the same UTF-16 text as the reader. Preserve
// whitespace in the range so the next preview cannot get stuck on a newline.
export function cutPoint(text, width, min = 48) {
  if (text.length <= width) return text.length
  let cut = text.lastIndexOf('\n', width - 1) + 1
  if (cut < min) {
    const last = text.slice(min - 1, width).match(/^.*[。！？；][”」』]?/su)
    cut = last ? min - 1 + last[0].length : width
  }
  if (/[\uD800-\uDBFF]/u.test(text[cut - 1])) cut--
  return cut
}

// An alternative selection in a manual preview, never a queue. Balance the
// pieces rather than spending another request on a few trailing lines.
export function readingSlices(sources) {
  const result = []
  for (const source of sources) {
    let { from, raw } = source
    for (let n = Math.ceil(raw.length / 1100); n > 1; n--) {
      const width = Math.ceil(raw.length / n)
      const size = cutPoint(raw, width, Math.floor(width * 0.7))
      if (!raw.slice(size).trim()) break
      result.push({ ...source, from, to: from + size, raw: raw.slice(0, size) })
      from += size
      raw = raw.slice(size)
    }
    result.push({ ...source, from, raw })
  }
  return result.filter((part) => part.raw.trim())
}
