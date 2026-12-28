// A chapter has real paragraph boxes, while the editor, history, assistant and
// backups all speak the same plain text with UTF-16 offsets and one LF per break.
// The WebView owns provisional text. Only reconcile rows after a committed edit.
function paragraph(text) {
  const row = document.createElement('div')
  row.append(text || document.createElement('br'))
  row.toggleAttribute('data-indented', /^[ \t\u3000]/u.test(text))
  return row
}

const rowOf = node => node.nodeType === Node.TEXT_NODE ? node.parentElement : node

class ChapterInput extends HTMLElement {
  saved = { start: 0, end: 0 }

  connectedCallback() {
    this.addEventListener('focus', this.restore)
    this.addEventListener('blur', this.remember, true)
    document.addEventListener('selectionchange', this.selectionChanged)
  }
  disconnectedCallback() {
    document.removeEventListener('selectionchange', this.selectionChanged)
  }

  // Selection moves to the question field or a sheet without taking the
  // manuscript caret with it. Restoring an unopened chapter must not focus it.
  restore() {
    this.setSelectionRange(this.saved.start, this.saved.end)
  }
  remember() {
    const selection = window.getSelection()
    if (!selection.rangeCount || !this.contains(selection.anchorNode) || !this.contains(selection.focusNode))
      return this.saved
    const range = selection.getRangeAt(0)
    const start = this.offsetOf(range.startContainer, range.startOffset)
    const end = range.collapsed ? start : this.offsetOf(range.endContainer, range.endOffset)
    this.saved = { start, end, backward: !range.collapsed && selection.anchorNode === range.endContainer &&
      selection.anchorOffset === range.endOffset }
    return this.saved
  }
  selectionChanged = () => {
    if (document.activeElement !== this) return
    const { start, end } = this.saved
    const current = this.remember()
    if (start !== current.start || end !== current.end) this.dispatchEvent(new Event('selectionchange'))
  }
  offsetOf(node, offset) {
    if (node === this && offset === this.childNodes.length) return this.value.length
    let row = node === this ? this.childNodes[offset] : node
    while (row.parentNode !== this) row = row.parentNode
    const range = document.createRange()
    range.selectNodeContents(this)
    range.setEnd(node, offset)
    let length = range.toString().length
    while ((row = row.previousSibling)) length++
    return length
  }
  get caret() { return document.activeElement === this ? this.remember() : this.saved }
  get selectionStart() { return this.caret.start }
  get selectionEnd() { return this.caret.end }
  get selectionDirection() { return this.caret.backward ? 'backward' : 'forward' }

  textRange(start, end) {
    const range = document.createRange()
    let at = 0
    for (const row of this.children) {
      const next = at + row.textContent.length
      const text = row.firstChild?.nodeType === Node.TEXT_NODE ? row.firstChild : row
      if (at <= start && start <= next) range.setStart(text, start - at)
      if (end <= next) {
        range.setEnd(text, end - at)
        return range
      }
      at = next + 1
    }
  }
  setSelectionRange(start, end) {
    const size = this.value.length
    this.saved = { start: Math.min(start, size), end: Math.min(end, size) }
    if (document.activeElement !== this) return
    const range = this.textRange(this.saved.start, this.saved.end)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
  }
  revealCaret() {
    if (document.activeElement !== this) return
    const range = window.getSelection().getRangeAt(0)
    const rect = range.getClientRects()[0] || rowOf(range.startContainer).getBoundingClientRect()
    const box = this.getBoundingClientRect()
    const pad = parseFloat(getComputedStyle(this).lineHeight) / 2
    if (rect.bottom > box.bottom - pad) this.scrollTop += rect.bottom - box.bottom + pad
    else if (rect.top < box.top + pad) this.scrollTop -= box.top - rect.top + pad
  }
  get value() {
    return Array.from(this.childNodes, row => row.textContent).join('\n')
  }
  set value(content) {
    this.replaceChildren(...content.split('\n').map(paragraph))
    this.toggleAttribute('data-empty', !content)
  }
  // Native block splits and multiline pastes disagree about the final LF at
  // an empty boundary. Express each as a single plain-text history operation.
  paragraphEdit({ inputType, dataTransfer, data }) {
    if (inputType === 'insertLineBreak' || inputType === 'insertParagraph') return '\n'
    if (inputType === 'insertFromPaste') return (dataTransfer?.getData('text/plain') ?? data)?.replace(/\r\n?/g, '\n')
    if (inputType === 'insertText' && data?.includes('\n')) return data
  }
  setRangeText(replacement, start, end) {
    const range = this.textRange(start, end)
    const first = rowOf(range.startContainer)
    const last = rowOf(range.endContainer)
    const text = first.textContent.slice(0, range.startOffset) + replacement + last.textContent.slice(range.endOffset)
    if (first !== last) {
      range.setStartBefore(first)
      range.setEndBefore(last)
      range.deleteContents()
    }
    last.replaceWith(...text.split('\n').map(paragraph))
    this.setSelectionRange(start + replacement.length, start + replacement.length)
  }
  normalizeParagraphs(inputType) {
    const rows = Array.from(this.childNodes)
    // Plaintext editing can split a text node, insert a literal newline, or
    // replace the whole selection with a bare text node (notably on paste).
    const dirty = rows.filter(row => row.nodeName !== 'DIV' || row.childNodes.length !== 1 ||
      row.textContent.includes('\n') || (row.textContent ? row.firstChild.nodeType !== Node.TEXT_NODE : row.firstChild.nodeName !== 'BR'))
    if (!rows.length || dirty.length) {
      const { start, end } = this.remember()
      if (!rows.length) this.value = ''
      for (const row of dirty) {
        // Blink pads an Enter at the end of a plaintext block with a second
        // LF to hold the caret. A paste or a deliberate blank line is literal.
        const lines = row.textContent.split('\n')
        if (inputType === 'insertLineBreak' && row.textContent.endsWith('\n\n')) lines.pop()
        row.replaceWith(...lines.map(paragraph))
      }
      this.setSelectionRange(start, end)
    }
    this.toggleAttribute('data-empty', this.children.length === 1 && !this.firstChild.textContent)
    for (const row of this.children) row.toggleAttribute('data-indented', /^[ \t\u3000]/u.test(row.textContent))
  }
}

if (!customElements.get('pinix-chapter')) customElements.define('pinix-chapter', ChapterInput)
