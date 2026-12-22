export const parts = { lead: '主角', support: '重要配角', cameo: '短暂出场' }
export const ties = {
  family: '亲情',
  friends: '友情',
  lovers: '恋爱',
  rivals: '宿敌',
  partners: '搭档',
  mentor: '师徒',
}
export const emptyConnections = () => ({ people: [], themes: [], relationships: [] })

const synonyms = new Map([
  ['if线', 'IF'],
  ['if', 'IF'],
  ['番外篇', '番外'],
  ['日常向', '日常'],
  ['paro', '架空'],
])
export function canonicalTag(tag) {
  const cleaned = tag.trim().normalize('NFKC').replace(/^#+/u, '')
  return synonyms.get(cleaned.toLowerCase()) || cleaned
}
export function tagNames(value) {
  const input = Array.isArray(value) ? value : (value || '').split(/[\s,，、]+/u)
  return [...new Set(input.map(canonicalTag).filter(Boolean))]
}
export function publicationTags(value, schedule, chapters) {
  const tags = tagNames(value)
  const entries = Object.entries(schedule || {}).filter(([tag]) => tags.includes(tag))
  for (const [tag, at] of entries)
    if (!chapters.some((c) => c.id === at)) throw Error('标签「' + tag + '」的揭示章节未选中。')
  return { tags, tagAt: Object.fromEntries(entries) }
}

export function publicConnections(value, chapters, objects, fandoms) {
  if (!value) return {}
  const available = new Set(chapters.map((c) => c.id))
  const names = new Set()
  const checkTime = (at) => {
    if (at && !available.has(at)) throw Error('关联的揭示章节未选中，请重新核对。')
    return at || ''
  }
  const label = (name, scope) => {
    const key =
      scope +
      '|' +
      name
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[\s·・]/gu, '')
    if (!name.trim() || names.has(key)) throw Error('请填好关联名称，移除重复项。')
    names.add(key)
    return name.trim()
  }
  const people = value.people.map(({ name, fandom, object, role, at }) => {
    if (fandom && !fandoms.includes(fandom)) throw Error('请确认人物「' + name + '」的所属圈子。')
    const entry = object && objects.find((o) => o.id === object && o.kind === 'person')
    if (object && !entry) throw Error('请重新确认「' + name + '」对应的人物档案。')
    const start = entry?.at
    const order = (id) => chapters.findIndex((c) => c.id === id)
    checkTime(at)
    const when = start && order(start) > order(at) ? start : at || ''
    return { name: label(name, 'person:' + fandom), fandom, object, role, at: when }
  })
  const themes = value.themes.map(({ name, at }) => ({ name: label(name, 'theme'), at: checkTime(at) }))
  const relationships = value.relationships.map(({ type, directed, participants, at }) => {
    if (participants.length < 2 || participants.length > 6 || participants.some((i) => !people[i]))
      throw Error('请为关系选择 2 至 6 个人物。')
    if (directed && participants.length !== 2) throw Error('单向关系需要按顺序选择两人。')
    return { type, directed, participants: [...participants], at: checkTime(at) }
  })
  return people.length || themes.length ? { connections: { people, themes, relationships } } : {}
}
