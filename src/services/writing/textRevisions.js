// The same jsdiff sequence drives the inline marks and the review sheet.
// Store unchanged text once. Never locate a replacement by searching for it
// again: two identical phrases may deliberately have different decisions.
export function reviewEdits(parts) {
  const edits = []
  let unchanged = ''
  for (const part of parts) {
    if (!part.added && !part.removed) {
      unchanged += part.value
      continue
    }
    // Adjacent single-character changes within a word belong together.
    let edit = edits.at(-1)
    if (!edit || unchanged.length >= 4 || /[\n。！？；，、,.!?]/u.test(unchanged)) {
      edit = { prefix: unchanged, before: '', after: '' }
      edits.push(edit)
      unchanged = ''
    }
    edit.before += unchanged + (part.removed ? part.value : '')
    edit.after += unchanged + (part.added ? part.value : '')
    unchanged = ''
  }
  return { edits, suffix: unchanged }
}

export function selectedText({ edits, suffix }, kept) {
  return edits.map((e, i) => e.prefix + (kept.has(i) ? e.before : e.after)).join('') + suffix
}
