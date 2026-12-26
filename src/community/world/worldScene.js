import { onMounted, onBeforeUnmount } from 'vue'
import { readLink } from '../shell/runtime/scope'
import { ui } from '../shell/runtime/navigation'
import { useAssistantBack } from '../shell/runtime/usePageViewport'

export function useSceneBack(scene, blocked = () => false) {
  function back(e) {
    if (blocked() || ui.panel || (e.type === 'keydown' && e.key !== 'Escape')) return
    if (!scene.value?.back?.()) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  useAssistantBack()
  onMounted(() => {
    window.addEventListener('pinax:mobile-back', back, true)
    window.addEventListener('keydown', back, true)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('pinax:mobile-back', back, true)
    window.removeEventListener('keydown', back, true)
  })
}

// Cross-links are derived from the projected entries, never from the full book.
export function connections(archive, object) {
  const id = object.id
  const facts = archive.facts.filter((f) => f.subject === id || f.object === id || f.knownBy.includes(id))
  const related = new Set(object.related)
  for (const { members } of archive.ties || [])
    if (members.includes(id)) for (const actor of members) related.add(actor)
  for (const o of archive.objects) if (o.related.includes(id)) related.add(o.id)
  for (const f of facts) {
    related.add(f.subject)
    related.add(f.object)
  }
  related.delete(id)
  return {
    facts,
    links: archive.objects.filter((o) => related.has(o.id)),
    pictures: archive.pictures.filter((p) => p.links.includes(id)),
  }
}

export function passageLink(book, chapter, paragraph) {
  const link = readLink(book, chapter, book.version)
  link.query.peek = '1'
  if (Number.isInteger(paragraph)) link.query.p = paragraph
  return link
}

export function scopeLabel(chapters) {
  const read = chapters.filter((c) => c.read)
  if (!read.length) return '作品节选'
  const last = read.at(-1)
  return chapters.indexOf(last) === read.length - 1 && last.title
    ? '读至〈' + last.title + '〉'
    : '已读 ' + read.length + ' 章'
}

// A revised chapter can keep its link even if the paragraph failed to relocate.
export function sourceOf(item, book) {
  const { parent, plot } = item
  if (!book || parent?.id !== book.id) return
  const same = parent.version === book.version
  if (!same && parent.currentVersion !== book.version) return
  const chapter = book.chapters.find((ch) => ch.read && ch.id === (plot?.chapter || parent.chapter))
  if (!chapter) return
  const p = same ? (plot?.paragraph ?? parent.paragraph) : plot?.currentParagraph
  return {
    chapter,
    paragraph: p,
    link: passageLink(book, chapter.id, p),
    text: sourceLabel(chapter, p),
  }
}

export function sourceLabel(chapter, paragraph) {
  return [chapter.title, Number.isInteger(paragraph) && '第 ' + (paragraph + 1) + ' 段']
    .filter(Boolean)
    .join(' · ')
}

export function galleryRows(plates) {
  const groups = []
  for (const pic of plates) {
    const previous = groups.at(-1)
    const wide = (pic.width || 1) >= (pic.height || 1)
    if (wide && previous?.pair && previous.items.length === 1 && previous.chapter === pic.chapter) {
      previous.items.push(pic)
    } else {
      const starts = previous?.chapter !== pic.chapter
      groups.push({ chapter: pic.chapter, starts, pair: !starts && wide, items: [pic] })
    }
  }
  return groups
}
