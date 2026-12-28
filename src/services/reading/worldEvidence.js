import { splitSentences } from '@pinax/core/fact/domain/segment.js'
import { personalTitle } from './readingNames.js'

// A reference is an index into this request, never a book offset supplied by
// the model. Each approved range starts a new run, even across identical lines.
export function passageIndex(sources) {
  const rows = []
  for (const [part, { raw, from = 0 }] of sources.entries()) {
    let start,
      cursor = 0
    function flush() {
      if (start === undefined) return
      const hit = { offset: from + start, end: from + cursor, quote: raw.slice(start, cursor) }
      const previous = rows.at(-1)
      // A radio announcement often starts a fresh line. Never look outside
      // the reader's current selection for its attribution.
      const reported =
        previous?.part === part && /^[“「『"]/u.test(hit.quote) && report.test(previous.hit.quote)
      rows.push({ part, hit, reported })
      start = undefined
    }
    for (const [line] of raw.matchAll(/\S[^\n]*/gu)) {
      // Keep dialogue with its punctuation. Pack very short lines but avoid
      // numbering every sentence of a 5,000 character unbroken paragraph.
      if (start !== undefined && cursor - start >= 6) flush()
      for (const sentence of splitSentences(line)) {
        const pieces = sentence.length <= 112 ? [sentence] : sentence.match(/[\s\S]{1,56}/gu)
        for (const piece of pieces) {
          const at = raw.indexOf(piece, cursor)
          const end = at + piece.length
          if (start !== undefined && end - start > 112) flush()
          start ??= at
          cursor = end
        }
      }
    }
    flush()
  }
  return rows
}

// Only the roles needed by this type travel over the wire. The local record
// shape is shared with earlier books, their corrections and the relation view.
const binary = new Map([
  ['身份', ['identity', '担任']],
  ['称呼', ['alias', '又名']],
  ['规则', ['rule', ' → ']],
])

function unpack({ kind, words }) {
  const [subject, verb, third = '', fourth = '', fifth = ''] = words
  if (!subject || !verb || words.some((w) => w !== w.trim())) return
  const row = { subject, object: '', action: verb, item: '', place: '' }
  if (binary.has(kind) && words.length === 2) {
    const [name, action] = binary.get(kind)
    return { ...row, kind: name, action, object: verb }
  }
  if (verb.length > 20) return
  if (kind === '事件' && words.length <= 4) return { ...row, kind: 'event', item: third, place: fourth }
  if (!third) return
  if (kind === '交接' && fourth && transfer.test(verb))
    return { ...row, kind: 'event', object: third, item: fourth, place: fifth }
  if (['关系', '方位'].includes(kind) && words.length === 3)
    return { ...row, kind: kind === '关系' ? 'relation' : 'place', object: third }
}

const pronoun = /^(?:我|你|您|他|她|它|自己|对方|我们|你们|他们|她们)$/u
const report = /据说|据传|传闻|传言|听说|听闻|谣传|有人说|都说|播报|报道|(?:广播|电台)[^。！？]*(?:报|说|传来|宣布)/u
const transfer = /^(?:交|递|送|转交|还|借|托付|转|交还|传递|移交|转赠)给?$/u
const naming =
  /^(?:[，,]\s*)?(?:又名|又叫|也叫|名叫|名唤|人称|就是|化名为?|被?称[为作]|的?(?:本名|原名|别名|绰号|外号|小名)(?:是|叫|叫作)?)$/u
const uncertain = /[?？]|如果|假如|假设|或许|也许|可能是|说不定|似乎|未必|假冒|冒充|假扮|谎称/u
const intent =
  /(?:没|未|不曾|否认|打算|想要?|准备|计划|取消|拒绝|明天|明日|后天)[有再曾能]?(?:把[^，。；！？]*)?$/u
const unrealized =
  /^(?:否认|打算|想要?|准备|计划|取消|明天|明日|后天|(?:没[有能]?|未|不曾)(?:去|到|来|出发|进入|抵达|前往|交|递|送|还|上车))/u
const measure =
  /^(?:[约近共余还多了]*[零〇一二两三四五六七八九十百千万亿半\d.]+(?:公斤|千克|公里|分钟|小时|元|克|两|钱|斤|米|尺|秒|岁|年|个|件|张|枚|人))+$/u

function fixedPosition({ subject, action, object }, quotes) {
  if ([subject, object].some((word) => /(?:车|船|航班|飞机)$/u.test(word))) return false
  return quotes.some((q) => {
    if (![subject, object, action].every((w) => q.includes(w))) return false
    if (/并非|不(?:在|与|是|通|相)|没有|未曾|未与/u.test(q)) return false
    // A route immediately followed by a vehicle is not a landmark.
    if (
      [subject, object].some((word) =>
        /^(?:末班|首班|公共|公交|巴士|列|客|轮)*(?:车|船)/u.test(q.slice(q.indexOf(word) + word.length)),
      )
    )
      return false
    if (/毗邻|相邻|相连/u.test(action)) return true
    if (/通往|通向/u.test(action)) return directed(q, subject, action, object)
    if (!/东|南|西|北|侧|旁|对面|隔壁|附近|上方|下方/u.test(action)) return false
    // The two landmarks must participate in the same spatial predicate.
    // "北桥东边有旅馆，南仓在西边" does not place 南仓 east of 北桥.
    for (const reference of [object + action, object + '的' + action, object + '以' + action]) {
      const i = q.indexOf(reference)
      if (i < 0) continue
      const before = q.slice(0, i)
      const suffix = q.slice(i + reference.length)
      if (
        /^(?:$|[，,。！？；、”」』]|有|是)/u.test(suffix) &&
        ['在', '位于', '坐落在', '就在'].some((verb) => before.endsWith(subject + verb))
      )
        return true
      const after = q.slice(i + reference.length).replace(/^[，,]/u, '')
      if (
        ['是', '有', '就是', '便是', '坐落着', '矗立着'].some(
          (verb) =>
            after.startsWith(verb + subject) &&
            /^(?:$|[，,。！？；、”」』])/u.test(after.slice(verb.length + subject.length)),
        )
      )
        return true
    }
    return false
  })
}

function directed(q, a, verb, b) {
  const start = q.indexOf(a)
  if (start < 0) return false
  const at = q.indexOf(verb, start + a.length)
  return at >= 0 && q.includes(b, at + verb.length)
}

function namesSamePerson(q, first, second) {
  const a = q.indexOf(first)
  const b = q.lastIndexOf(second)
  if (a < 0 || b < a + first.length) return false
  const link = q.slice(a + first.length, b)
  // Calling someone to do something is not an alias. Look for a naming
  // construction, including "管甲叫乙" and "都叫甲乙".
  const before = q.slice(0, a)
  if (link === '叫' || link === '唤') return /[管把]$/u.test(before)
  if (link === '就是' && q[b + second.length] === '的') return false
  return naming.test(link) || (!link && /(?:都|也|常)叫$/u.test(before))
}

function apprenticeship(quotes, pupil, teacher, refs) {
  // A bystander in the same sentence is not the apprentice.
  for (const q of quotes) {
    const after = (name) =>
      q.includes(name)
        ? q.slice(q.indexOf(name) + name.length).replace(/^(?:早年|当年|自幼|正式|已经|曾经|曾|已)/u, '')
        : ''
    const student = after(pupil)
    const master = after(teacher)
    if (
      student.startsWith('师从' + teacher) ||
      ['拜', '拜了', '拜入'].some((v) => student.startsWith(v + teacher) && /^(?:为师|门下)/u.test(master)) ||
      ['收', '收下', '收了'].some(
        (v) => master.startsWith(v + pupil) && /^(?:为徒|为弟子|做徒弟)/u.test(student),
      )
    )
      return true
  }
  // Two lines of dialogue can have different first-person speakers.
  const ordered = refs.slice().sort((a, b) => a.hit.offset - b.hit.offset)
  const continuous = ordered.every((r, i) =>
    r.part === ordered[0].part && (!i || r.hit.offset - ordered[i - 1].hit.end <= 2),
  )
  const clauses = quotes.flatMap((q) => q.split(/[，,]/u))
  return clauses.some((q, i) =>
    ['师父', '师傅', '老师', '师尊'].some(
      (title) =>
        ['是', '就是'].some((v) => q.includes(pupil + '的' + title + v + teacher)) ||
        q.includes(teacher + '是' + pupil + '的' + title) ||
        (continuous && ['我叫' + pupil, '我是' + pupil].includes(clauses[i - 1]) &&
          ['我', '我的'].some((me) => ['是', '就是'].some((v) => q.startsWith(me + title + v + teacher)))),
    ),
  )
}

// Bind a verb to its subject within a statement. An attributed quotation is
// one statement; the next sentence packed into the same ref is independent.
function predicate(q, subject, action) {
  const a = q.indexOf(subject)
  if (a < 0) return false
  const v = q.indexOf(action, a + subject.length)
  if (v < 0) return q.includes(action) && /的，?是(?:我|他|她)?$/u.test(q.slice(0, a))
  const link = q.slice(a + subject.length, v)
  if (/看见|听见|看到|听到|望见|告诉/u.test(link)) return false
  return !link.includes('，') || /，(?:才|又|就|便|却|再)?$/u.test(link)
}

function supported(row, quotes, refs) {
  const { subject, object, action, kind, item, place, status } = row
  const has = (word) => quotes.some((q) => q.includes(word))
  if (
    subject === object ||
    item.length > 24 ||
    place.length > 24 ||
    [subject, object, item, place].some((w) => w && (pronoun.test(w) || !has(w)))
  )
    return false
  if (status === '明示' && (refs.some((r) => r.reported) || quotes.some((q) => report.test(q)))) return false
  if (status === '明示') quotes = quotes.filter((q) => !uncertain.test(q))
  if (kind === 'identity') {
    // A job title must be attached to this person, not just found on the same line.
    return quotes.some(
      (q) =>
        q.includes(object + subject) ||
        ['是', '任', '担任', '当上', '曾任', '现任', '就是'].some((v) => q.includes(subject + v + object)),
    )
  }
  if (kind === 'alias')
    return !personalTitle.test(subject) && !personalTitle.test(object) &&
      quotes.some((q) => namesSamePerson(q, subject, object) || namesSamePerson(q, object, subject))
  if (kind === 'place') return fixedPosition(row, quotes)
  if (kind === 'rule')
    return quotes.some(
      (q) =>
        q.includes(subject) &&
        q.indexOf(object) >= q.indexOf(subject) + subject.length &&
        /若|须|不得|得[去先经]|方[可能许准]|允许|则|才[可能许准]|需|凡|必|禁止|不[许能准可]/u.test(q),
    )
  if (kind === 'relation' && action === '师从')
    return apprenticeship(
      quotes.filter((q) => !/(?:拒绝|未|不曾|没|打算|准备)(?:有)?(?:拜|收|师从)/u.test(q)),
      subject,
      object,
      refs,
    )

  const proof = quotes.filter((q) => predicate(q, subject, action))
  if (!proof.length) return false
  // The modifier may be inside the extracted verb, or just before it.
  if (
    status === '明示' &&
    (unrealized.test(action) || proof.some((q) => intent.test(q.slice(0, q.indexOf(action)))))
  )
    return false
  if (status === '约定' && /^(想去|打算|想要|希望)/u.test(action)) return false
  if (object && transfer.test(action))
    return proof.some((q) => {
      const at = q.indexOf(action + object, q.indexOf(subject) + subject.length)
      if (at < 0) return false
      const end = q.indexOf('，', at)
      const start = q.lastIndexOf('，', q.indexOf(subject)) + 1
      return q.slice(start, end < 0 ? q.length : end).includes(item)
    })
  if (kind === 'event' && item && !measure.test(item) && !proof.some((q) => q.includes(item))) return false
  if (
    kind === 'relation' &&
    !proof.some(
      (q) =>
        directed(q, subject, action, object) &&
        !/^[我你您他她它]/u.test(q.slice(q.indexOf(action) + action.length)),
    )
  )
    return false
  return true
}

export function readFact(entry, refs) {
  const fields = unpack(entry)
  if (!fields) return
  const row = { ...fields, status: entry.status }
  const lines = refs.map((r) => r.hit.quote)
  const quotes = lines.flatMap((q) => {
    // Elliptical measurements must follow their subject in the same ref.
    if (
      row.kind === 'event' &&
      measure.test(row.item) &&
      q.includes(row.subject + '。' + row.action + row.item)
    )
      return [q]
    return q.match(/(?:“[^”\n]*”|「[^」\n]*」|[^“「。！？；\n])+[？]?/gu) || []
  })
  // A prefixed title is not a second name to merge across a book.
  if (
    row.kind === 'alias' &&
    /(?:师|官|长|掌柜|门卫|医生|教授|管家)$/u.test(row.object) &&
    quotes.some((q) => q.includes(row.object + row.subject))
  ) {
    row.kind = 'identity'
    row.action = '担任'
  }
  if (!supported(row, quotes, refs)) return
  if (row.kind === 'event' && measure.test(row.item)) {
    if (measure.test(row.place)) return
    row.amount = row.item
    row.item = ''
  }
  if (row.place) {
    // Some providers put a literal quantity in the fourth event column.
    // Preserve it for the reader without creating a location in the atlas.
    if (measure.test(row.place)) {
      row.amount = row.place
      row.place = ''
    } else if (
      !quotes.some((q) => {
        const pos = q.indexOf(row.place)
        if (pos < 0) return false
        const prefix = q.slice(Math.max(0, pos - 8), pos)
        return (
          /[在于到进出落至][^，。！？]*$/u.test(prefix) &&
          !/(?:向|往|从|驶去|赶去)[^，。！？]*$/u.test(prefix)
        )
      })
    )
      return
  }
  return row
}
