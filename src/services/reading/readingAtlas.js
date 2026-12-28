// Adapted from Pinax manuscriptAtlas / atlasDiscovery. Keep the two sentence
// orders and the eight bearings. A direction of travel is not a location.
const compass = '(东北|西北|东南|西南|东|西|南|北)'
const noun = String.raw`((?:(?![在的于向有着了是到他她我你])\p{Script=Han}){1,8}?(?:市场|公馆|学院|学校|书店|车站|旅馆|码头|渡口|教堂|邮局|医院|神庙|书院|客栈|衙门|街|巷|坊|城|港|村|镇|市|关|河|湖|岛|桥|湾|谷|堡|山|塔|楼|寺|台|路|殿|馆|园|门|站))`
const direct = new RegExp(
  '^' + noun + '(?:位于|坐落在|在)' + noun + '(?:的|以)?' + compass + '(?:边|侧|面|方|部)?$',
  'u',
)
const reverse = new RegExp(
  '^' +
    noun +
    '(?:的|以)?' +
    compass +
    '(?:边|侧|面|方)?[，,]?(?:就是|是|有|坐落着|矗立着|便是)' +
    noun +
    '$',
  'u',
)
const doubtful =
  /据说|听说|传闻|曾经|未必|好像|仿佛|不是|并非|不在|也许|可能|如果|假如|梦见|难道|先前|原来|过去|以前|后来|并不|[?？“”「」『』"]/u
const rule =
  /^(?:凡是?.{2,30}(?:必须|均须|一律|不得|禁止|方可|，须|否则)|只有[^，]{2,24}，?才(?:允许|可|准|能)[^，]{1,18}$|(?:严禁|禁止).{2,24}$|未经.{1,20}(?:不得|禁止|不可))/u

// Scan inside a read interval, including sentences straddling two cached
// pages. At a gap the first fragment could have lost a negation or speaker.
export function localLines(page, prefix, text) {
  const input = prefix + page.body
  const base = page.from - prefix.length
  const hits = []
  if (!/[东西南北凡须才禁未]/u.test(input)) return hits
  for (const m of input.matchAll(/[^。！？；\n]+(?:[。！？；\n]|$)/gu)) {
    const quote = m[0].trim()
    if (quote.length < 5 || quote.length > 96 || doubtful.test(quote)) continue
    const offset = base + m.index + m[0].indexOf(quote)
    const end = offset + quote.length
    if (end <= page.from || (!m.index && base > 0)) continue
    if (end !== text.length && !/[。；！\n]$/u.test(m[0])) continue
    const sentence = quote.replace(/[。；！]$/u, '')
    if (rule.test(sentence) && !/[你我他她]/u.test(sentence)) {
      hits.push({ offset, end, quote, kind: 'rule' })
      continue
    }
    if (!/[东西南北]/u.test(sentence)) continue
    const d = direct.exec(sentence)
    const r = !d && reverse.exec(sentence)
    if (!d && !r) continue
    const [subject, object, direction] = d ? d.slice(1) : [r[3], r[1], r[2]]
    if (subject.includes(object) || object.includes(subject)) continue
    hits.push({ offset, end, quote, subject, object, direction, kind: 'place' })
  }
  return hits
}

const vectors = {
  东: [1, 0],
  西: [-1, 0],
  南: [0, 1],
  北: [0, -1],
  东北: [1, -1],
  东南: [1, 1],
  西北: [-1, -1],
  西南: [-1, 1],
}
const bearing = /^以?([东西][南北]?|[南北])(?:边|侧|面|方|部)?$/u
const key = (a, b) => JSON.stringify([a, b].sort())
export function locationOf(change) {
  return (
    change.kind === 'place' &&
    (bearing.test(change.action) || /^(?:旁边?|对面|隔壁|附近|上方|下方)$/u.test(change.action))
  )
}

// Project only bearings the reader can inspect now. Opposite descriptions
// of the same pair must agree. Never infer a missing edge through a third pin.
export function placeIndex(lines, world, names) {
  const pairs = new Map()
  const overridden = [...world.removed, ...world.records.filter((c) => c.origin === 'reader')].filter(
    (c) => c.kind === 'place',
  )
  const add = (from, to, direction, hit) => {
    const a = names.get(from),
      b = names.get(to)
    if (a?.kind !== 'place' || b?.kind !== 'place' || a === b || !a.count || !b.count) return
    const pair = key(a.id, b.id)
    const [dx, dy] = vectors[direction]
    if (pairs.has(pair)) {
      const old = pairs.get(pair)
      if (!old) return
      const sign = old.a === a ? 1 : -1
      if (old.dx !== sign * dx || old.dy !== sign * dy) pairs.set(pair, null)
    } else pairs.set(pair, { a, b, dx, dy, hit })
  }
  for (const c of world.records.slice().reverse()) {
    if (c.kind !== 'place' || !c.confirmed || c.status !== '明示') continue
    const direction = bearing.exec(c.action)?.[1]
    if (direction) add(c.subject, c.object, direction, c.sources.at(-1))
  }
  for (const line of lines.slice().reverse()) {
    if (
      overridden.some(
        (c) =>
          key(c.subject, c.object) === key(line.subject, line.object) &&
          c.sources.some((s) => s.offset < line.end && line.offset < s.end),
      )
    )
      continue
    add(line.subject, line.object, line.direction, line)
  }
  const sites = new Map()
  function link(center, pin, dx, dy, hit) {
    if (!sites.has(center.id)) sites.set(center.id, { center, pins: [] })
    sites.get(center.id).pins.push({ pin, dx, dy, hit })
  }
  for (const pair of pairs.values()) {
    if (!pair) continue
    const { a, b, dx, dy, hit } = pair
    link(b, a, dx, dy, hit)
    link(a, b, -dx, -dy, hit)
  }
  return sites
}
