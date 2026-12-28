export {
  acl,
  archiveAt,
  splitParagraphs,
  readKey,
  publicPolicy,
} from '@pinax/core/contracts/communityPublication'
import { archiveAt } from '@pinax/core/contracts/communityPublication'
import { visiblePictures } from '@pinax/core/contracts/communityPictures'
import { bindings, projectEntities } from './discovery.mjs'
import { worldGraph } from '../src/services/community/worldGraph.js'
import { worldComposition } from '../src/services/community/worldComposition.js'
import { sampleArt, winterBells } from './sampleArt.mjs'

// Intersect actual reading with every applicable cutoff before archiveAt applies
// identity changes, map gates or picture anchors. Missing chapters stay missing.
export function chapterWindow(work, seen, limits = []) {
  const order = work.chapters.map((c) => c.id)
  const end = limits.filter(Boolean).reduce((i, id) => Math.min(i, order.indexOf(id)), order.length - 1)
  const chapters = work.chapters.slice(0, end + 1).filter((c) => seen(work, c.id))
  const ids = new Set(chapters.map((c) => c.id))
  return { chapters, seen: (_, id) => ids.has(id) }
}

export function readerArchive(work, seen, link = (id) => id) {
  const archive = archiveAt(work, seen)
  // Relationship slots refer to this edition, never to a display name or another book.
  // Reuse the same visibility rules as discovery, including delayed identities.
  if (work.entities?.some((e) => e.kind === 'relationship')) {
    const open = (id) => seen(work, id)
    const { visible, safeName } = visibility(work, work, archive.objects, open, open)
    const ties = []
    projectEntities(work.entities, visible, open, safeName, (pair) => {
      const members = pair.participants.map((index) => work.entities[index].object)
      if (members.every((id) => visible.get(id)?.kind === 'person') && new Set(members).size === members.length)
        ties.push({ members, type: pair.type, directed: pair.directed, at: pair.at })
    })
    if (ties.length) archive.ties = ties
  }
  if (work.sample) {
    // The catalogue keeps chapter hashes, not bodies. Only a collated sample can
    // provide a second textual source alongside its illustrated passages.
    if (work.mentions?.length) {
      const ids = new Set(archive.objects.map(o => o.id))
      archive.observations = work.mentions.filter(m => seen(work, m.at) && ids.has(m.a) && ids.has(m.b))
    }
    const anchors = new Map((work.facts || []).map(f => [f.id, f.paragraph]))
    for (const fact of archive.facts) {
      const paragraph = anchors.get(fact.id)
      if (Number.isInteger(paragraph) && fact.at && seen(work, fact.at)) fact.paragraph = paragraph
    }
    const sources = new Map((work.objects || []).map(o => [o.id, o.citation]))
    for (const object of archive.objects) {
      const source = sources.get(object.id)
      if (!source || !seen(work, source.chapter)) continue
      const passages = (object.passages ||= [])
      if (!passages.some(p => p.chapter === source.chapter && p.paragraph === source.paragraph))
        passages.unshift({ ...source })
    }
  }
  const pictures = []
  const locations = new Map()
  const placements = new Map((work.images || []).map((p) => [p.placement, p]))
  const illustrated = new Set((work.images || []).map((p) => p.chapter || work.chapters[0].id))
  for (const { id: chapter } of work.chapters) {
    if (!illustrated.has(chapter) || !seen(work, chapter)) continue
    for (const { id, ...pic } of visiblePictures(work, chapter, seen, archive.objects)) {
      const plate = {
        ...pic,
        thumbnail: link(id, true),
        url: link(id),
        quote: placements.get(pic.placement)?.anchor?.quote || '',
      }
      pictures.push(plate)
      for (const object of pic.links) {
        const key = JSON.stringify([object, chapter, pic.after])
        if (!locations.has(key)) locations.set(key, plate)
      }
    }
  }
  for (const object of archive.objects) {
    for (const line of object.passages || []) {
      const picture = locations.get(JSON.stringify([object.id, line.chapter, line.paragraph]))
      if (picture) line.picture = { placement: picture.placement, thumbnail: picture.thumbnail }
    }
  }
  const comic = sampleComic(work, archive.objects, pictures, link)
  const result = { ...archive, map: link(archive.map), pictures, ...(comic && { comic }) }
  // A later chapter may have been read while a required person, relation or
  // plate is still absent. Do not even send its identifier in that window.
  if (work.opening && (!work.opening.at || seen(work, work.opening.at))) {
    const { mode, focus } = work.opening
    const plan = worldComposition({ ...result, opening: { mode, focus } }, null, worldGraph(result))
    if (plan.focus) result.opening = { mode, focus }
  }
  return result
}

// Author preview and publication use the same simulated reading order.
export function previewArchive(work, through) {
  const ids = work.chapters.map((c) => c.id)
  const finished = new Set(ids.slice(0, ids.indexOf(through) + 1))
  const seen = (_, chapter) => finished.has(chapter)
  const entities = bindings(work.connections || {}, work.id || 'preview')
  return { seen, archive: readerArchive({ ...work, entities }, seen) }
}

export function openingAvailable(work) {
  const { at } = work.opening
  if (at && !work.chapters.some((c) => c.id === at)) return false
  return !!previewArchive(work, at).archive.opening
}

// A public plate is eligible only after the chapter and all of its cast
// survive the same edition/reading-window projection as the source artwork.
function sampleComic(work,objects,pictures,link) {
  if(!work.sample || work.id!=='winter'||work.version!=='winter-1') return
  const source=pictures.find(p=>p.placement==='north-bridge'&&p.chapter==='bells')
  const cast=['ring','li','market','bridge','chestnut']
  if(!source || !cast.every(id=>objects.some(o=>o.id===id))) return
  const art=link(sampleArt.bells)
  return {title:'停钟报时',author:work.author,chapter:source.chapter,placement:source.placement,
    panels:[
      {id:'corner',url:art,crop:'50% 0%',visual:'拐过街角，李维德低头看着怀里的钟',paragraph:6,links:['li','ring','bridge','market'],caption:winterBells.corner+'\n'+winterBells.again},
      {id:'tower',url:art,crop:'50% 100%',visual:'卖栗子的老人隔着白汽望向塔楼',paragraph:8,links:['chestnut','ring','market'],dialogue:[{text:winterBells.vendor}]},
    ]}
}

// An original draft may use only entries revealed before this chapter.
export function draftObjectsAt(draft, chapter) {
  const index = draft.chapters.findIndex((c) => c.id === chapter)
  const read = new Set(draft.chapters.slice(0, Math.max(0, index)).map((c) => c.id))
  const objects = (draft.objects || []).filter((o) => o.name && o.id && typeof o.text === 'string')
  return archiveAt({ objects, chapters: draft.chapters }, (_, id) => read.has(id)).objects
}
export const kinds = {
  world: '原作',
  fanfic_serial: '连载',
  side_story: '番外',
  illustration: '插画',
  comic: '漫画',
  analysis: '考据',
  lore_entry: '设定',
  discussion: '讨论',
  prompt: '命题',
  recommendation: '推荐',
}
export function isTopic(item) {
  return ['prompt', 'discussion', 'analysis', 'recommendation'].includes(item.kind)
}
export const roles = { person: '人物', place: '地点', event: '事件', concept: '设定' }
export const authorship = { human: '真人创作', assisted: 'AI 辅助', generated: 'AI 创作' }
export const policyLabels = {
  fork: '允许继续创作',
  ai: '允许 AI 辅助',
  export: '允许导出作品',
  tavern: '允许导出角色卡与世界书',
}
export const modes = {
  alternative: '如果事情没有这样发生',
  viewpoint: '换一个人的视角',
  extra: '补写这里没有讲的故事',
  free: '自己写',
}
export const tagList = (text) => [
  ...new Set(
    text
      .split(/[,，、\s]+/u)
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean),
  ),
]
const nameKey = (name) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·・]+/gu, '')
const names = (entry) => [entry.name, ...(entry.aliases || [])].filter(Boolean).map(nameKey)

// A free-form tag can name a person before their entry, alias or later identity is visible.
function visibility(row, root, objects, revealed, seen) {
  const visible = new Map(objects.map((o) => [o.id, o]))
  const known = new Set()
  const withheld = new Set()
  const held = new Set()
  const delayed = new Set()
  for (const e of row.entities || []) {
    if (!e.at || seen(e.at)) continue
    if (e.name) held.add(nameKey(e.name))
    if (e.object) delayed.add(e.object)
  }
  for (const entry of root.objects || []) {
    // A reader still knows the original name after a later reveal replaces it.
    for (const stage of [entry, ...(entry.reveals || [])]) {
      const open = visible.has(entry.id) && (stage === entry || revealed(stage.at))
      for (const name of names(stage)) (delayed.has(entry.id) ? held : open ? known : withheld).add(name)
    }
  }
  const hidden = [...withheld].filter((name) => name && !known.has(name))
  const safeName = (tag) => {
    const key = nameKey(tag)
    for (const name of held) if (name && key.includes(name)) return false
    return known.has(key) || !hidden.some((name) => key.includes(name))
  }
  return { visible, safeName, delayed }
}

export function discoveryFields(row, root, objects, revealed, seen = revealed) {
  const { visible, safeName, delayed } = visibility(row, root, objects, revealed, seen)
  const entities = projectEntities(row.entities || [], visible, seen, safeName)
  const tags = row.tags.filter(
    (tag) => safeName(tag) && (!Object.hasOwn(row.tagAt || {}, tag) || seen(row.tagAt[tag])),
  )
  const characters = row.characters.filter((id) => visible.has(id) && !delayed.has(id))
  const cast = characters.map((id) => {
    const { name, aliases } = visible.get(id)
    return { id, name, aliases }
  })
  return {
    tags,
    characters,
    cast,
    entities,
    related: (row.related || []).filter((id) => visible.has(id) && !delayed.has(id)),
  }
}

export function summary(row, discovery, seen, read = seen) {
  const {
    id,
    version,
    world,
    kind,
    title,
    excerpt,
    author,
    authorId,
    ai,
    cover,
    complete,
    date,
    featured,
    words,
    mode,
    parent,
    recommend,
    sample,
    worldTitle,
    policy,
  } = row
  return {
    id,
    version,
    world,
    kind,
    title,
    excerpt,
    author,
    authorId,
    ai,
    cover,
    ...(kind === 'world' && id === world && (row.map || row.objects?.length > 1 || row.facts?.length) && { hasArchive: true }),
    ...(sample && row.source?.url?.startsWith('https://') && { source: row.source }),
    ...(sample && row.setting && { setting: row.setting }),
    ...discovery,
    complete,
    date,
    featured,
    words,
    mode,
    fandoms: row.fandoms || [],
    parent: parent
      ? {
          id: parent.id,
          version: parent.version,
          chapter: parent.chapter,
          paragraph: parent.paragraph,
          ...(parent.placement && { placement: parent.placement }),
        }
      : null,
    recommend,
    sample,
    worldTitle,
    policy,
    chapters: row.chapters.map((ch, i) => ({
      id: ch.id,
      title: i === 0 || seen(row, ch.id) || seen(row, row.chapters[i - 1].id) ? ch.title : '',
      read: read(row, ch.id),
    })),
  }
}
