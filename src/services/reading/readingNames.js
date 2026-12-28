// A collision suspends the binding to one individual without deleting it.
const multiple = /(?:(?:两[个位名]|另有?一[个位名])(?:同名的)?(?:名叫|叫作|叫)?|两人都叫|同名同姓的|和[他她]同名的)(?=([\p{Script=Han}·]{2,20}))/gu

export function nameMarks(text, from = 0) {
  return Array.from(text.matchAll(multiple), (m) => ({
    offset: from + m.index,
    prefix: m[0],
    tail: m[1],
  }))
}

export function repeatedNames(marks, names) {
  const found = new Map()
  const terms = [...names].sort((a, b) => b.length - a.length)
  // If the lead straddles pages the later piece has the complete spelling.
  const complete = new Map(marks.map((m) => [m.offset, m]))
  for (const { offset, prefix, tail } of complete.values()) {
    const name = terms.find((word) => tail.startsWith(word))
    if (!name || found.has(name) || tail[name.length] === '的') continue
    const quote = prefix + name
    found.set(name, { offset, end: offset + quote.length, quote })
  }
  return found
}

export const personalTitle = /^(?:我的?)?(?:爸爸?|妈妈?|父亲|母亲|爹|娘|哥哥?|弟弟?|姐姐?|妹妹?|师[父傅尊]|老师)$/u

const spellings = (p) => [p.name, ...p.aliases]

// A second card sharing an alias cannot become a unique match just
// because a conflicting card was withheld from the request.
export function peopleGroups(people) {
  const owners = new Map()
  for (const p of people)
    for (const name of spellings(p)) {
      if (!owners.has(name)) owners.set(name, [])
      owners.get(name).push(p)
    }
  return (person) => {
    const group = new Set([person])
    for (const p of group)
      for (const name of spellings(p)) for (const other of owners.get(name)) group.add(other)
    return group
  }
}

export function uniquePeople(people, marks) {
  const conflicts = repeatedNames(marks, people.flatMap(spellings))
  const blocked = people.filter((p) => spellings(p).some((s) => conflicts.has(s) || personalTitle.test(s)))
  if (!blocked.length) return people
  const group = peopleGroups(people)
  const omit = new Set()
  for (const p of blocked) if (!omit.has(p)) for (const other of group(p)) omit.add(other)
  return people.filter((p) => !omit.has(p))
}
