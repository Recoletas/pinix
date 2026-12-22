import { compareText, resolvedText, sameText } from './relayText.js'

const uuid = () => crypto.randomUUID()
const stale = () => Error('接力内容已变化，请刷新后重新核对。')
const project = ({ title, body }) => ({ title, body })
export function closingRelay({ id, origin, owner, bookId, name, rev }) {
  return { id, origin, owner, bookId, name, rev, closing: true }
}
function advance(link, event, local, payload) {
  const version = { key: event.chapter, local, version: event.id, base: project(payload) }
  const index = link.chapters.findIndex((c) => c.key === event.chapter)
  if (index < 0) link.chapters.push(version)
  else link.chapters.splice(index, 1, version)
}

// Device journal. The receiver records its intended target before touching a file.
// The sender advances its baseline only after seeing the receiver's receipt.
export function relaySession({ side, origin, api, guard, store, books, bookId, accountId }) {
  let owner = accountId
  const phone = side === 'phone'
  const path = (link, suffix) => '/private/' + link.id + '/' + suffix
  const call = async (url, body) => {
    guard()
    const result = await api(url, body)
    guard()
    return result
  }
  function initial(id = uuid()) {
    return { id, origin, owner, bookId: bookId || uuid(), chapters: [], sent: [], rev: 0 }
  }
  async function save(link, remove = false) {
    guard()
    await store.save(link, remove)
    link.rev++
  }
  async function clear(link) {
    const response = await call(path(link, 'close'), {})
    if (!response.cleared) throw Error('云端清除尚未完成。')
    await save(link, true)
  }
  async function close(link) {
    const closing = closingRelay(link)
    if (!link.closing) await save(closing)
    await clear(closing)
  }
  async function clearPending() {
    if (!owner) return
    for (const link of await local()) if (link.closing) await clear(link)
  }
  async function reconcile(link, box) {
    let dirty = false
    if (box && !link.opened) {
      link.opened = true
      dirty = true
    }
    for (const sent of [...link.sent]) {
      const event = box?.changes.find((e) => e.id === sent.request.id)
      if (!event || event.status === 'pending') continue
      if (event.status === 'received') advance(link, event, sent.local, sent.request.payload)
      link.sent.splice(link.sent.indexOf(sent), 1)
      dirty = true
    }
    if (link.intent) {
      const event = box?.changes.find((e) => e.id === link.intent.id)
      if (event?.status === 'received') {
        advance(link, event, link.intent.local, link.intent.incoming)
        delete link.intent
        dirty = true
      } else if (event?.status === 'expired') {
        delete link.intent
        dirty = true
      }
    }
    if (dirty) await save(link)
  }
  const belongs = (link) =>
    link.origin === origin && (!owner || owner === link.owner) && (!bookId || link.bookId === bookId)
  const local = async () => (await store.list()).filter(belongs)
  async function refresh() {
    let index = await call('/private')
    if (owner && index.owner !== owner) throw Error('接力账号已切换，请重新打开。')
    owner = index.owner
    const links = (await local()).filter((row) => row.owner === owner)
    const closing = links.filter((row) => row.closing)
    for (const link of closing) await clear(link)
    if (closing.length) index = await call('/private')
    if (index.owner !== owner) throw stale()
    const entries = []
    let removed = 0
    for (const link of links.filter((row) => !row.closing)) {
      const box = index.bindings.find((b) => b.id === link.id)
      if (!box && link.opened) {
        await save(link, true)
        removed++
        continue
      }
      await reconcile(link, box)
      entries.push(await describe(link, box))
    }
    if (phone) {
      for (const box of index.bindings.filter((b) => !links.some((row) => row.id === b.id))) {
        const first = box.changes.find((e) => e.side === 'desktop' && e.status === 'pending')
        const link = initial(box.id)
        link.opened = true
        entries.push(await describe(link, box, first))
      }
    } else if (!entries.length) entries.push(await describe(initial()))
    return { ...index, entries, closed: closing.length, removed }
  }

  async function describe(link, box, unbound) {
    const changes = box?.changes || []
    const pending = changes.filter((e) => e.status === 'pending')
    const incoming = pending.filter((e) => e.side !== side)
    const catalog = phone && !link.rev ? null : await books.catalog(link.bookId)
    const unknown = phone && !catalog && !link.chapters.length
    const name = catalog?.title || link.name
    const retry = link.sent.filter((row) => !changes.some((e) => e.id === row.request.id))
    const expired = changes.filter(
      (e) =>
        e.status === 'expired' &&
        !changes.some((c) => c.chapter === e.chapter && +new Date(c.sentAt) > +new Date(e.sentAt)),
    )
    const unavailable = unknown && !unbound && !incoming.length
    return {
      link,
      name,
      pending,
      incoming,
      retry,
      expired,
      unavailable,
      unknown,
      missing: !unknown && !catalog,
      canSend: !!catalog && !pending.length && !link.sent.length && !link.intent,
      last: changes.at(-1),
    }
  }
  async function outgoing(link) {
    const catalog = await books.catalog(link.bookId)
    if (!catalog?.chapters.length) throw Error('这本书没有可交接的章节。')
    link.name = catalog.title
    const chapters = catalog.chapters
    const last = link.chapters.at(-1)
    const start = last ? chapters.findIndex((ch) => ch.id === last.local) : chapters.length - 1
    if (start < 0) throw Error('找不到上次交接的章节，请先恢复原章。')
    const rows = []
    let tail = last?.key || null
    for (const [i, ch] of chapters.entries()) {
      const current = link.chapters.find((c) => c.local === ch.id)
      if (!current && i < start) continue
      const { payload, stamp } = await books.read(link.bookId, ch.id, catalog)
      const unchanged = current && sameText(payload, current.base)
      // Re-pair a phone after reinstall without manufacturing an edit.
      if (unchanged && (phone || rows.length || i !== chapters.length - 1)) continue
      const chapter = current?.key || uuid()
      const request = {
        id: uuid(),
        chapter,
        side,
        base: current?.version || null,
        after: current ? null : tail,
        ...(!tail && { open: true }),
        payload,
      }
      rows.push({ request, stamp, local: ch.id, selected: true, resend: !!unchanged })
      if (!current) tail = chapter
    }
    return rows
  }
  async function transmit(link, row) {
    try {
      const event = await call(path(link, 'send'), row.request)
      if (!link.opened) {
        link.opened = true
        await save(link)
      }
      return event
    } catch (error) {
      // A definitive rejection can be re-planned. An interrupted response
      // must keep the same ID, even if the writer keeps typing offline.
      if ([403, 409, 410, 413, 422].includes(error.status)) {
        link.sent = link.sent.filter((s) => s.request.id !== row.request.id)
        await save(link, !link.opened && !link.sent.length)
      }
      throw error
    }
  }
  async function send(link, rows) {
    for (const { local, stamp, request } of rows.filter((row) => row.selected)) {
      const current = await books.read(link.bookId, local)
      if (current.stamp !== stamp || !sameText(current.payload, request.payload)) throw stale()
      const row = { local, request }
      link.sent.push(row)
      await save(link)
      await transmit(link, row)
    }
  }
  async function retry(link, rows) {
    for (const row of rows) await transmit(link, row)
  }

  async function inspect({ link, incoming, unknown }) {
    const catalog = unknown ? null : await books.catalog(link.bookId)
    const chapterIds = catalog?.chapters.map((c) => c.id) || []
    const targets = new Map(link.chapters.map((ch) => [ch.key, ch]))
    const rows = []
    let tail = chapterIds.at(-1)
    for (const event of incoming) {
      const payload = await call(path(link, 'content/' + event.id))
      const resume = link.intent?.id === event.id ? link.intent : null
      const mapped = targets.get(event.chapter)
      const local = mapped?.local || resume?.local || uuid()
      const exists = chapterIds.includes(local)
      if (mapped && !exists) throw Error('本机已移除「' + payload.title + '」，请先恢复原章。')
      const current = exists ? await books.read(link.bookId, local, catalog) : null
      const previous = targets.get(event.after)
      const mismatch = !exists && event.after && previous?.local !== tail
      const base = mapped?.version === event.base ? mapped.base : undefined
      const written = !!resume && current && sameText(current.payload, resume.desired)
      const separate = !!event.base && !mapped
      const compare = compareText(current?.payload, base, payload)
      const row = {
        event,
        local,
        payload,
        current,
        compare,
        written,
        asNew: !exists,
        separate,
        reviewPosition: !!mismatch || separate,
        confirmed: false,
        title: payload.title,
        after: tail,
        tail: catalog?.chapters.at(-1)?.title,
        expected: previous?.base?.title,
      }
      rows.push(row)
      if (!exists) {
        targets.set(event.chapter, { local, base: payload })
        tail = local
      }
    }
    return { catalog, rows }
  }

  async function receive(link, { catalog, rows }) {
    let order = catalog?.order
    for (const row of rows) {
      const { event, local, payload, current, asNew, after, written } = row
      if (row.reviewPosition && !row.confirmed) throw Error('请先确认续章的位置和章名。')
      let desired = written ? link.intent.desired : resolvedText(row.compare, payload)
      if (!desired) throw Error('请先选择要保留的段落。')
      if (asNew) desired = { ...desired, title: row.title.trim() }
      if (!desired.title || desired.title.length > 120) throw Error('请填写 120 字以内的章名。')
      const latest = await call(path(link, 'content/' + event.id))
      if (!sameText(latest, payload)) throw stale()
      const target = {
        bookId: link.bookId,
        local,
        desired,
        stamp: current?.stamp,
        asNew,
        after,
        order,
        relayId: event.id,
        resume: link.intent?.id === event.id && sameText(link.intent.desired, desired),
      }
      link.opened = true
      link.name = catalog?.title || payload.bookTitle
      link.intent = { id: event.id, local, incoming: project(payload), desired: project(desired) }
      await save(link)
      guard()
      if (!written) await books.write(target)
      if (books.sync) await books.sync(target)
      const result = await books.read(link.bookId, local)
      if (!sameText(result.payload, desired)) throw Error('本机读回的正文或章名有变化，请核对后再确认。')
      if (asNew || current?.payload.title !== desired.title) order = (await books.catalog(link.bookId)).order
      await call(path(link, 'accept'), { id: event.id, side })
      advance(link, event, local, payload)
      delete link.intent
      await save(link)
    }
  }
  return { local, refresh, close, clearPending, outgoing, send, retry, inspect, receive }
}
