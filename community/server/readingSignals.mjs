import { isCentral } from '../discovery.mjs'

// Compute these sets once per response. All names come from public card fields,
// never the raw publication or the reader's unfiltered subscription list.
export function readingSignals(friends, lists, prefs) {
  const subscribed = new Set(friends.map((f) => f.type + ':' + f.id))
  const follows = (type, id) => subscribed.has(type + ':' + id)
  const collected = new Set(lists.filter((l) => follows('list', l.id)).flatMap((l) => l.works))
  const tags = new Set(prefs.reading?.tags)
  const learned = prefs.paused ? {} : prefs.learned || {}
  return (item) => {
    const scores = []
    if (follows('author', item.authorId)) scores.push([40, '关注的作者'])
    const interest = item.fandoms.find((name) => follows('fandom', name))
    if (interest) scores.push([28, '关注了「' + interest + '」'])
    if (follows('world', item.world)) scores.push([26, '关注的世界'])
    const topic = item.entities.find((e) => isCentral(e) && follows('entity', e.id))
    if (topic) scores.push([36, '关注了「' + topic.name + '」'])
    if (item.characters.some((id) => follows('character', item.world + ':' + id)))
      scores.push([34, '关注的角色'])
    if (collected.has(item.id)) scores.push([24, '关注的合集'])
    // Several synonymous tags on one publication must not outweigh a follow.
    const direct = item.tags.find(
      (t) => follows('tag', t) || tags.has(t) || prefs.worlds?.[item.world]?.includes(t),
    )
    if (direct) scores.push([16, '喜欢的标签「' + direct + '」'])
    else {
      const [tag] = item.tags.filter((t) => learned[t] > 0).sort((a, b) => learned[b] - learned[a])
      if (tag) scores.push([Math.min(10, learned[tag] * 2), '你喜欢或收藏过「' + tag + '」'])
    }
    if (item.kind === prefs.reading?.kind) scores.push([12, '常读体裁'])
    return scores
  }
}
