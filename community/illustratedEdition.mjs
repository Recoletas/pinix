import { pictureAnchor } from '@pinax/core/contracts/communityPictures'
import { sampleArt } from './sampleArt.mjs'
import { samplePolicy, citation } from './sample.mjs'

// A location in the collated edition is always a unique passage in one named section.
// A hidden section never supplies prose, even for a point already on the map.
export function illustratedEdition({ key, parts, lines, credit, art, image, archive, facts, ...work }) {
  const chapters = parts.map(([id, title], i) => ({
    id,
    title,
    body: lines[i].join('\n'),
  }))
  const locate = (index, words) => citation(chapters[index], words)
  const [caption, width, height] = art
  const [index, words, links] = image
  const { chapter, paragraph: after } = locate(index, words)
  const objects = archive.map(([kind, id, name, text, section, phrase, extra]) => ({
    kind,
    id,
    name,
    text,
    at: section < 0 ? '' : chapters[section].id,
    citation: locate(Math.max(0, section), phrase),
    ...extra,
  }))
  const id = work.id
  return {
    ...work,
    version: id + '-1',
    world: id,
    worldTitle: work.title,
    kind: 'world',
    sample: true,
    mode: 'free',
    complete: true,
    facts: facts.map(({ cite, ...fact }) => ({
      ...fact,
      paragraph: locate(
        chapters.findIndex((c) => c.id === fact.at),
        cite
      ).paragraph,
    })),
    parent: null,
    chapters,
    objects,
    characters: objects.filter((o) => o.kind === 'person').map((o) => o.id),
    policy: { ...samplePolicy, tavern: false },
    words: chapters.reduce((sum, c) => sum + c.body.length, 0),
    cover: sampleArt[key],
    credit,
    images: [
      {
        id: sampleArt[key],
        placement: id + '-art',
        chapter,
        after,
        links,
        width,
        height,
        caption,
        anchor: pictureAnchor(lines[index], after),
      },
    ],
  }
}
