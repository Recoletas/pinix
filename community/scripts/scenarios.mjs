import { log } from 'node:console'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { readWorkPackage } from '@pinax/core/contracts/communityPublication'
import { exportCard, exportLorebook, importTavern } from '@pinax/core/contracts/communityTavern'
import { readCommunityCard } from '../../shared/readCommunityCard.js'
import { arrangeIssue, turnIssue } from '../readingPicks.mjs'
import { storyIdeas } from '../storyIdeas.mjs'
import { fixtureEditions } from '../sampler.mjs'
import { createSampler } from '../sampleProjection.mjs'
import { sample as stories } from '../sample.mjs'
import { readingMoments } from '../../src/services/community/readingMoments.js'
import { readKey, splitParagraphs } from '../content.mjs'

const { sampler } = createSampler(fixtureEditions)

const full = { fork: true, ai: true, export: true, tavern: true }
const closed = { fork: false, ai: false, export: false, tavern: false }
const first = { id: 'river', title: '重逢', body: '下雪那天，她把钟拨回了四点。\n看门人已经走了。' }
const second = { id: 'gate', title: '钥匙', body: '信上只有一枚蜡印。' }
const document = {
  kind: 'world',
  title: '雪夜报时',
  policy: full,
  chapters: [first, second],
  ai: 'human',
  tags: ['日常向'],
  characters: ['watch'],
  objects: [
    {
      kind: 'person',
      id: 'watch',
      name: '看门人',
      text: '他守桥。',
      related: ['pier'],
      reveals: [{ at: 'gate', name: '陆斐', text: '旧港继承人' }],
    },
    {
      kind: 'place',
      id: 'pier',
      at: 'river',
      name: '断桥',
      text: '桥尽头。',
      x: 55,
      y: 34,
      pinFact: 'inheritance',
    },
  ],
  facts: [
    { id: 'inheritance', text: '继承旧港', subject: 'watch', object: 'pier', at: 'gate', knownBy: ['watch'] },
    { id: 'clock', text: '四点换班', subject: 'watch', knownBy: ['watch'] },
    { id: 'unknown', text: '守桥人未曾到场的宴会', subject: 'watch', knownBy: [] },
  ],
}
const finish = (edition, chapter) => ({ id: edition.id, version: edition.version, chapter })
const source = (edition, chapter) => ({
  ...finish(edition, chapter.id),
  paragraph: 0,
  quote: chapter.body.split('\n')[0],
})
const safe = (value) => assert.doesNotMatch(JSON.stringify(value), /旧港|陆斐|泄底/u)
export async function runScenarios({ api, base, db, invocations }) {
  const register = (name, email) => ({
    name,
    email: email + '@example.org',
    password: 'test-only-' + randomUUID(),
    invite: 'atlas',
  })
  const guest = { guest: randomUUID() }
  await classicReading(api, {guest:randomUUID()})
  // Deployed readers may ask for a sample by file name before their offline bundle has it.
  const sample = await api(guest, 'read/winter?chapter=bells')
  const samplePlate = sample.media.find((picture) => picture.after === 5)
  const files = base + '/api/community/files/'
  const served = await fetch(files + samplePlate.url)
  assert.equal(served.headers.get('content-type'), 'image/webp')
  assert.deepEqual(
    Buffer.from(await served.arrayBuffer()),
    await readFile(new URL('../../public/winter-market.webp', import.meta.url)),
  )
  assert.equal((await fetch(files + 'site.webmanifest')).status, 404)
  const join = async (name, email, viewer) => {
    const info = register(name, email)
    return { ...(await api(viewer, 'join', info)), ...info }
  }
  await api(null, 'join', { ...register('路过', 'visitor'), invite: '' }, 403)
  const owner = await join('春山', 'spring')
  const writer = await join('林深', 'forest')
  const judge = await join('校者', 'editor')
  await privateRelay(api, db, await join('接力作者', 'relay'), writer)
  await db.query('UPDATE readers SET moderator=true WHERE name=$1', [judge.name])
  await api(writer, 'moderation', undefined, 403)
  await api(null, 'publish', document, 401)
  const png = await readFile(new URL('../../public/pinax-icon-192.png', import.meta.url))
  const img = await api(owner, 'images', new Blob([png], { type: 'image/png' }))
  await api(owner, 'images', new Blob(['broken'], { type: 'image/png' }), 400)
  await api(writer, 'images/' + img.id, undefined, 404)
  await api(writer, 'publish', { ...document, cover: img.id }, 400)
  const original = {
    ...document,
    tags: [...document.tags, '看门人×陆斐'],
    map: img.id,
    mapAt: 'gate',
    images: [{ id: img.id, caption: '泄底的图注', at: 'gate', chapter: 'river', after: 1 }],
  }
  await api(owner, 'publish', { ...original, author_notes: 'secret' }, 422)
  await api(judge, 'follow', { type: 'tag', id: '看门人×陆斐', active: true })
  const v1 = await api(owner, 'publish', original)
  const home = (who) => api(who, 'home')
  const initial = await home(guest)
  const owl = (view) => view.feed.find((w) => w.id === 'beika-owl')
  const locked = ['江户川柯南', '推理']
  assert.deepEqual(owl(initial).tags, locked)
  assert.equal(initial.worlds['beika-owl'].ties, undefined)
  assert.doesNotMatch(JSON.stringify(owl(initial)), /赫敏|搭档/u)
  assert.deepEqual(owl(sampler({})).tags, locked)
  assert.deepEqual((await api(guest, 'read/beika-owl')).tags, locked)
  const beforeReveal = await home(judge)
  assert(!beforeReveal.messages.some((m) => m.version === v1.version))
  assert.doesNotMatch(beforeReveal.feed.find((w) => w.id === v1.id).reason, /陆斐/u)
  await api(judge, 'react', { type: 'like', id: 'beika-owl', active: true })
  assert.equal((await home(judge)).preferences.learned['赫敏'], undefined)
  await api(judge, 'progress', finish(owl(initial), 'text'))
  await api(judge, 'progress', finish(v1, 'gate'))
  const revealed = await home(judge)
  assert(owl(revealed).tags.includes('赫敏'))
  assert.deepEqual(revealed.worlds['beika-owl'].ties, [
    { members: ['conan', 'hermione'], type: 'partners', directed: false, at: 'text' },
  ])
  assert(owl(revealed).entities.some((e) => e.type === 'partners' && e.participants.length === 2))
  assert(owl(sampler({ [readKey(owl(initial), 'text')]: 1 })).tags.includes('赫敏'))
  assert(revealed.messages.some((m) => m.version === v1.version))
  assert.match(revealed.feed.find((w) => w.id === v1.id).reason, /陆斐/u)
  await api(judge, 'preferences', { eraseHistory: true })
  const reset = await home(judge)
  assert.deepEqual(owl(reset).tags, locked)
  assert.equal(reset.worlds['beika-owl'].ties, undefined)
  assert.doesNotMatch(JSON.stringify(owl(reset)), /赫敏|搭档/u)
  assert(!reset.messages.some((m) => m.version === v1.version))
  const before = initial.worlds[v1.id]
  safe(initial)
  assert.equal(before.map, '')
  assert.deepEqual(
    before.objects.map((o) => o.name),
    ['看门人'],
  )
  assert.deepEqual(before.objects[0].related, [])
  safe(await api(guest, 'read/' + v1.id))
  await api(guest, 'progress', finish(v1, 'river'))
  const reader = await join('小桥', 'reader', guest)
  const halfway = (await home(reader)).worlds[v1.id]
  assert.equal(halfway.objects[1].x, undefined)
  assert.equal((await home(guest)).worlds[v1.id].objects.length, 1)
  const tavern = await api(reader, 'tavern/' + v1.id)
  safe(tavern)
  for (const version of ['v2', 'v3']) {
    const card = exportCard(tavern, 'watch', version)
    safe(card)
    assert.equal(importTavern(card).objects[0].name, '看门人')
  }
  assert.equal(importTavern(exportLorebook(tavern)).objects.length, 2)
  const exported = await api(reader, 'tavern/' + v1.id + '/watch.png')
  const imported = await readCommunityCard(new File([Buffer.from(exported.png, 'base64')], 'watch.png'))
  safe(imported)
  assert.equal(imported.objects[0].name, '看门人')
  await api(reader, 'export/' + v1.id, undefined, 403)
  const temporary = { ...reader, temp: randomUUID() }
  const measure = async (who) =>
    api(who, 'progress', {
      ...finish(v1, 'river'),
      sample: { foreground: 61, backtracks: 1, discussions: 2 },
    })
  const overview = async () => (await api(judge, 'moderation')).metrics
  await measure(reader)
  assert.equal((await overview()).samples, 0)
  await api(reader, 'preferences', { shareReading: true })
  await measure(temporary)
  assert.equal((await overview()).samples, 0)
  await measure(reader)
  const measured = await overview()
  assert.deepEqual([measured.samples, measured.seconds, measured.backtracks, measured.opened], [1, 61, 1, 2])
  await api(reader, 'preferences', { shareReading: false })
  assert.equal((await overview()).samples, 0)
  await api(temporary, 'progress', finish(v1, 'gate'))
  assert.equal((await home(temporary)).worlds[v1.id].objects[0].name, '陆斐')
  await api(temporary, 'temporary/end', {})
  assert.equal(Object.keys((await home(temporary)).progress).length, 0)
  safe(await home(reader))
  log(
    '✓ invite, upload, guest migration, temporary progress, identity, relationships, map, V2/V3, PNG and lorebook',
  )
  for (const ch of [first, second]) await api(writer, 'progress', finish(v1, ch.id))
  const chapter = await api(writer, 'read/' + v1.id)
  // The art on chapter one is deliberately revealed only by finishing chapter two.
  assert.equal(chapter.media.length, 0)
  assert.equal(chapter.references.map, '')
  assert.doesNotMatch(JSON.stringify(chapter), /泄底的图注|陆斐/)
  const revealedArt = (await home(writer)).worlds[v1.id].pictures[0]
  assert.equal(revealedArt.after, 1)
  const image = await fetch(base + '/api/community/files/' + revealedArt.url)
  assert.equal(image.headers.get('content-type'), 'image/webp')
  assert.equal((await home(writer)).worlds[v1.id].objects[1].x, 55)
  const comment = {
    ...finish(v1, first.id),
    paragraph: 0,
    reply: null,
    quote: true,
    spoilerAt: 'gate',
    text: '@小桥 泄底',
  }
  const spoiler = await api(writer, 'comments', comment)
  const comments = () => api(reader, 'read/' + v1.id)
  assert((await comments()).comments[0].folded)
  safe(await comments())
  assert(!(await home(reader)).messages.some((m) => m.kind === 'mention'))
  await api(reader, 'comments', { ...comment, reply: spoiler.id, text: '测试' }, 409)
  await api(reader, 'progress', finish(v1, 'gate'))
  const earlier = await api(reader, 'archive/' + v1.id + '?version=' + v1.version + '&chapter=river')
  const revisited = await api(reader, 'read/' + v1.id + '?chapter=river')
  for (const scope of [earlier, revisited.references]) {
    assert.equal(scope.objects.find((o) => o.id === 'watch').name, '看门人')
    assert.equal(scope.objects.find((o) => o.id === 'pier').x, undefined)
    assert(!scope.facts.some((f) => f.id === 'inheritance'))
  }
  await api(guest, 'archive/' + v1.id + '?chapter=gate', undefined, 404)
  assert((await home(reader)).messages.some((m) => m.kind === 'mention'))
  const answer = await api(reader, 'comments', { ...comment, reply: spoiler.id, text: '钟声的时间。' })
  assert((await home(writer)).messages.some((m) => m.kind === 'reply'))
  await api(reader, 'comments', { ...comment, text: '代开发票' }, 422)
  await api(writer, 'comments/hide', { id: answer.id }, 403)
  await api(owner, 'comments/hide', { id: answer.id })
  assert.equal((await comments()).comments.length, 1)
  const report = await api(reader, 'report', { id: v1.id, comment: spoiler.id, reason: '剧透' })
  await api(judge, 'review', { id: report.id, decision: 'mute' })
  assert((await home(writer)).self.muted)
  await api(writer, 'comments', comment, 403)
  await api(writer, 'appeal', { id: report.id, reason: '请核对折叠标记' })
  await api(judge, 'review', { id: report.id, decision: 'restore' })
  assert(!(await home(writer)).self.muted)
  assert.equal((await home(reader)).cases[0].decision, 'restore')
  assert.equal((await home(reader)).cases[0].appeal, null)
  assert.equal((await comments()).comments.length, 1)
  log('✓ paragraph reply, folded mentions, author moderation, reporting, mute, appeal and restoration')
  const pov = { id: v1.id, version: v1.version, at: 'river', actor: 'watch' }
  const context = await api(writer, 'context', pov)
  safe(context)
  assert.deepEqual(
    context.chapters.map((c) => c.id),
    ['river', 'gate'],
  )
  const anchored = await api(writer, 'context', { ...pov, at: 'gate', chapter: 'river' })
  safe(anchored)
  assert.deepEqual(
    anchored.chapters.map((c) => c.id),
    ['river'],
  )
  assert.deepEqual(
    context.facts.map((f) => f.id),
    ['clock'],
  )
  const trial = {
    source: pov,
    instruction: '收束语气',
    mode: 'rewrite',
    text: '雪下了一夜。',
    before: '天黑了。',
    after: '天亮了。',
    style: '第一人称',
    premise: '',
    selected: ['watch'],
  }
  const privateText = await api(writer, 'trial', {
    ...trial,
    source: { ...pov, chapter: 'river', paragraph: 0 },
  })
  assert(invocations[0].request.messages[1].content.includes(first.body.split('\n')[0]))
  assert.equal(privateText.tokens, 172)
  assert.deepEqual([privateText.remaining, privateText.free], [1, 0])
  safe(invocations)
  assert.doesNotMatch(JSON.stringify(invocations), /宴会/u)
  assert.equal(invocations[0].auth, 'Bearer fixture-grant')
  await api(writer, 'trial', trial, 429)
  const paid = await api(writer, 'trial', { ...trial, key: 'fixture-private' })
  assert.deepEqual([paid.remaining, paid.free], [0, 0])
  assert.equal(invocations[1].auth, 'Bearer fixture-private')
  await api(writer, 'trial', { ...trial, key: 'fixture-private' }, 429)
  assert(!JSON.stringify(await home(owner)).includes(privateText.text))
  const draft = {
    id: randomUUID(),
    revision: 0,
    content: { title: '私人草稿', chapters: [{ ...first, body: privateText.text }] },
  }
  const saved = await api(writer, 'drafts', draft)
  await api(writer, 'drafts', draft, 409)
  await api(reader, 'drafts/' + draft.id, undefined, 404)
  await api(writer, 'drafts/remove', saved)
  await api(writer, 'drafts/' + draft.id, undefined, 404)
  log('✓ viewpoint and chapter cutoff, private trial fixture, BYOK, allowance, optimistic drafts')
  const review = {
    kind: 'manuscript',
    mode: 'check',
    text: '汽笛响了。阿禾没有船票。',
    before: '',
    after: '',
    instruction: '核对此句',
    evidence: [{ kind: 'fact', text: '阿禾有船票' }],
  }
  await api(null, 'trial', review, 401)
  const checkedText = await api(judge, 'trial', review)
  assert.equal(checkedText.findings[0].quote, '阿禾没有船票。')
  assert(!('text' in checkedText))
  assert.match(JSON.stringify(invocations.at(-1).request), /阿禾有船票/u)
  await api(judge, 'trial', { ...review, key: 'fixture-private', text: '阿禾的票丢了。' }, 502)
  log('✓ 私稿核对单独返回依据，拒绝选段外的模型引文')
  const relation = (type, id, active = true) => ({ type, id, active })
  await api(reader, 'follow', relation('character', v1.id + ':watch'))
  const branch = {
    world: v1.id,
    kind: 'side_story',
    from: source(v1, first),
    title: '看门人日记',
    ai: 'human',
    characters: ['watch'],
    mode: 'viewpoint',
    chapters: [{ id: 'start', title: '出海', body: '雪尽，船开了。' }],
    diff: ['钟楼按潮汐报时'],
    allowAdoption: true,
    policy: full,
    tags: ['if线'],
  }
  await api(writer, 'publish', { ...branch, from: { ...branch.from, quote: '伪造的句子' } }, 422)
  const parked = await api(writer, 'drafts', { id: randomUUID(), revision: 0, content: branch })
  const jobs = () => api(writer, 'visual/' + parked.id)
  const picture = await api(writer, 'images', new Blob([png], { type: 'image/png' }))
  const visual = {
    id: randomUUID(),
    draft: parked.id,
    revision: parked.revision,
    chapter: 'start',
    kind: 'compare',
    after: 0,
    hash: createHash('sha256').update(branch.chapters[0].body).digest('hex'),
    reference: { id: picture.id },
  }
  const calls = invocations.length
  await api(writer, 'visual', { ...visual, reference: { id: img.id } }, 403)
  await api(writer, 'visual', { ...visual, reference: { placement: 'private' } }, 403)
  await api(writer, 'visual', { ...visual, selected: ['not-public'] }, 403)
  await api(writer, 'visual', { ...visual, hash: 'b'.repeat(64) }, 409)
  assert.equal(invocations.length, calls)
  const compare = await api(writer, 'visual', visual)
  assert.equal(compare.state, 'ready', compare.result.message)
  assert.equal((await api(writer, 'visual', visual)).result.text, compare.result.text)
  assert.equal(invocations.length, calls + 1)
  assert.equal(invocations.at(-1).auth, 'Bearer vision-grant')
  const failed = await api(writer, 'visual', {
    ...visual,
    id: randomUUID(),
    instruction: 'fixture-insufficient',
  })
  assert.equal(failed.state, 'failed')
  assert.match(failed.result.message, /余额不足/u)
  assert.equal((await jobs()).vision.remaining, 1)
  const write = await api(writer, 'visual', {
    ...visual,
    id: randomUUID(),
    kind: 'write',
    selection: { start: 0, end: branch.chapters[0].body.length, mode: 'rewrite' },
    instruction: '看门人正要上桥',
  })
  assert.equal(write.state, 'ready')
  const messages = invocations.at(-1).request.messages
  safe(messages)
  assert.ok(messages.at(-1).content[0].image_url.url.startsWith('data:image/jpeg'))
  await api(writer, 'visual', { ...visual, id: randomUUID() }, 429)
  assert.equal(invocations.length, calls + 3)
  const request = { ...visual, kind: 'draw', id: randomUUID() }
  const ctrl = new AbortController()
  const pending = fetch(base + '/api/community/visual', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + writer.token, 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: ctrl.signal,
  })
  for (let i = 0; i < 100 && invocations.length === calls + 3; i++)
    await new Promise((r) => setTimeout(r, 10))
  ctrl.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(invocations.at(-1).request.init_images?.[0])
  await api(writer, 'visual', { ...request, id: randomUUID() }, 409)
  const pendingList = await jobs()
  assert.equal(pendingList.jobs[0].state, 'running')
  assert.equal(pendingList.drawing.remaining, 1)
  assert.equal((await api(reader, 'visual/' + parked.id)).jobs.length, 0)
  for (let i = 0; i < 60 && (await jobs()).jobs[0].state === 'running'; i++)
    await new Promise((r) => setTimeout(r, 25))
  const recovered = await api(writer, 'visual', request)
  assert.equal(recovered.state, 'ready', recovered.result.message)
  assert.equal(invocations.length, calls + 4)
  const path = 'visual/' + request.id
  assert.match((await api(writer, path + '/image')).data, /^data:image\/webp/u)
  await api(reader, path + '/image', undefined, 404)
  const adopted = await api(writer, path + '/adopt', {})
  assert.deepEqual(await api(writer, path + '/adopt', {}), adopted)
  assert.equal((await jobs()).drawing.remaining, 1)
  await api(writer, path + '/dismiss', {})
  assert(!(await jobs()).jobs.some((j) => j.id === request.id))
  log('✓ authorized vision, private drawing, disconnect and resume, one debit, failure refund and adoption')
  const child = await api(writer, 'publish', branch)
  const currentBranch = await api(reader, 'read/' + child.id)
  assert.equal(currentBranch.references.objects[0].name, '看门人')
  assert(!JSON.stringify(currentBranch.references).includes('陆斐'))
  const card = (await home(reader)).feed.find((w) => w.id === child.id)
  assert.equal(card.quotation, first.body.split('\n')[0])
  assert.equal(card.cast[0].name, '看门人')
  assert((await home(reader)).messages.some((m) => m.kind === 'update' && m.version === child.version))
  assert(!(await home(guest)).feed.some((i) => i.id === child.id))
  await api(owner, 'feature', { id: child.id, version: child.version, active: true })
  await api(writer, 'offers/' + v1.id, undefined, 403)
  assert.equal((await api(owner, 'offers/' + v1.id)).length, 1)
  const grant = { world: v1.id, id: child.id, version: child.version, line: 0 }
  await api(owner, 'adoptions', { ...grant, confirm: false })
  await api(owner, 'adoptions', { ...grant, confirm: true })
  await api(owner, 'adoptions', { ...grant, confirm: true })
  assert.equal((await home(writer)).messages.filter((m) => m.kind === 'adopt').length, 1)
  await api(reader, 'progress', finish(child, 'start'))
  const grand = await api(reader, 'publish', {
    ...branch,
    title: '船上的钟',
    from: source(child, branch.chapters[0]),
  })
  assert(!(await home(owner)).feed.some((w) => w.id === grand.id))
  await api(owner, 'progress', finish(child, 'start'))
  assert((await home(owner)).feed.some((w) => w.id === grand.id))
  const forkPackage = await api(reader, 'export/' + grand.id)
  assert.equal(forkPackage.manifest.parent_snapshot_id, child.version)
  assert.equal(forkPackage.manifest.base_snapshot_id, v1.version)
  assert.equal(
    forkPackage.manifest.fork_anchor_id.excerpt_hash,
    createHash('sha256').update(branch.chapters[0].body).digest('hex'),
  )
  assert.deepEqual(
    readWorkPackage(forkPackage).attribution.map((p) => p.author),
    [owner.name, writer.name],
  )
  const revision = { ...branch, id: child.id, expected: child.version, allowAdoption: false }
  const update = await api(writer, 'publish', revision)
  const drawing = {
    world: v1.id,
    kind: 'illustration',
    title: '钟楼素描',
    ai: 'human',
    chapters: [{ ...first, body: '' }],
    images: [{ id: img.id }],
    policy: full,
  }
  await api(owner, 'publish', { ...drawing, images: [] }, 422)
  await api(owner, 'publish', { ...drawing, kind: 'side_story' }, 422)
  const plate = await api(owner, 'publish', drawing)
  const illustration = await api(owner, 'export/' + plate.id)
  assert.equal(readWorkPackage(illustration).chapters[0].body, '')
  assert.equal(illustration.assets.length, 1)
  const rec = {
    world: v1.id,
    kind: 'recommendation',
    recommend: child.id,
    from: { id: child.id, version: child.version },
    title: '这篇日记',
    ai: 'human',
    chapters: [first],
    policy: closed,
  }
  await api(owner, 'publish', { ...rec, from: undefined }, 422)
  const recommend = await api(owner, 'publish', rec)
  assert(!(await home(guest)).feed.some((w) => w.id === recommend.id))
  assert.equal((await api(reader, 'read/' + recommend.id)).parent.version, child.version)
  assert.equal((await api(owner, 'offers/' + v1.id)).length, 0)
  await api(owner, 'adoptions', { ...grant, confirm: false }, 409)
  await api(owner, 'feature', { id: child.id, version: child.version, active: true }, 409)
  assert.equal((await api(reader, 'read/' + child.id)).featured, false)
  const revoked = {
    ...original,
    expected: v1.version,
    id: v1.id,
    policy: closed,
    title: '修订本',
    chapters: [{ ...first, body: '新版正文。' }, second],
  }
  await api(owner, 'publish', revoked, 422)
  revoked.images = [{ ...original.images[0], after: 0 }]
  await api(owner, 'publish', revoked)
  await api(owner, 'publish', revoked, 409)
  assert.equal(
    (await api(reader, 'read/' + v1.id + '?version=' + v1.version)).paragraphs[0],
    first.body.split('\n')[0],
  )
  assert.equal((await api(reader, 'read/' + grand.id)).parent.version, child.version)
  await api(reader, 'publish', branch, 403)
  await api(reader, 'export/' + grand.id, undefined, 403)
  await api(writer, 'tavern/' + v1.id + '?version=' + v1.version, undefined, 403)
  await api(writer, 'trial', trial, 403)
  await api(
    writer,
    'trial',
    {
      kind: 'draft',
      mode: 'ask',
      source: pov,
      model: 'local-fixture',
      instruction: '这句是什么视角？',
      text: trial.text,
      history: [],
      quote: '',
      evidence: [],
    },
    403,
  )
  await api(writer, 'visual', { ...request, id: randomUUID() }, 403)
  assert.equal(invocations.length, calls + 4)
  await api(writer, 'drafts/remove', parked)
  assert.deepEqual((await jobs()).jobs, [])
  await assert.rejects(
    db.query('UPDATE passages SET body=$1 WHERE edition=$2', ['xxx', v1.version]),
    /immutable/,
  )
  log('✓ immutable V1 and V2, two-level forks, attribution, anchors, featured revision, revoked permissions')
  const list = await api(writer, 'lists', { title: '潮汐', work: child.id })
  await api(reader, 'follow', relation('list', list.id))
  await api(reader, 'react', relation('save', child.id))
  const after = await home(reader)
  assert.equal(after.preferences.learned.IF, 1)
  await api(reader, 'preferences', {
    paused: true,
    forget: 'IF',
    creating: { style: '克制', pov: '第三人称' },
    reading: { tags: ['日常'], kind: 'analysis' },
    worlds: { [v1.id]: ['港口'] },
  })
  const visits = (await overview()).reads
  await measure(reader)
  assert.equal((await overview()).reads, visits)
  await api(reader, 'desktop-preferences', undefined, 403)
  await api(reader, 'preferences', { sync: true })
  assert.deepEqual(await api(reader, 'desktop-preferences'), { creating: { style: '克制', pov: '第三人称' } })
  await api(reader, 'react', relation('like', child.id))
  assert.equal((await home(reader)).preferences.learned.IF, undefined)
  await api(reader, 'block', relation('tag', 'IF'))
  assert(!(await home(reader)).feed.some((w) => w.id === update.id))
  await api(reader, 'block', relation('tag', 'IF', false))
  assert((await home(reader)).feed.some((w) => w.id === update.id))
  log('✓ collections, preference separation, learning opt-out, desktop consent, reversible exclusion')
  await pictureRights(api, base, owner, reader, judge, img)
  await m8Continuity(api, owner, writer, reader)
  await m9WorldReading(api, owner, img, files)
  await m10VisualConsistency(api, owner, reader, img, invocations)
  await m11m12Studio(api, owner, writer, reader)
  await readerDiscovery(api, await join('拾页', 'pages'), owner, writer)
  await fanPublishing(
    api,
    await join('树梢', 'owl'),
    await join('车站', 'station'),
    await join('月台', 'platform'),
    invocations,
    png,
  )
  await chapterDiscussion(api, owner, writer, reader)
  await switchModels(api, owner, invocations)
}

async function chapterDiscussion(api, owner, writer, reader) {
  const root = await api(owner, 'publish', { ...document, title: '北岸的钟', tags: ['日常向', '陆斐'] })
  for (const ch of [first, second]) await api(writer, 'progress', finish(root, ch.id))
  await api(reader, 'progress', finish(root, first.id))
  const post = (ch, title) =>
    api(writer, 'publish', {
      world: root.id,
      from: source(root, ch),
      kind: 'discussion',
      title,
      ai: 'human',
      policy: closed,
      chapters: [{ id: 'post', title: '讨论', body: title }],
    })
  const early = await post(first, '钟声从哪来？')
  const late = await post(second, '陆斐就是旧港的继承人？')
  await api(owner, 'feature', { id: early.id, version: early.version, active: true })
  const comment = {
    ...finish(late, 'post'),
    paragraph: null,
    reply: null,
    quote: false,
    spoilerAt: '',
    text: '旧港见闻',
  }
  await api(writer, 'comments', comment)
  const range = (user, ch) =>
    api(user, 'archive/' + root.id + '?version=' + root.version + '&chapter=' + ch + '&include=works')
  const initial = await range(reader, first.id)
  await api(reader, 'progress', finish(root, second.id))
  for (const snapshot of [initial, await range(reader, first.id), await range(writer, first.id)]) {
    safe(snapshot)
    assert.deepEqual(snapshot.book.tags, ['日常'])
    assert.deepEqual(
      snapshot.works.map((item) => item.id),
      [early.id],
    )
    assert(snapshot.works[0].featured)
    assert(!snapshot.facts.some((f) => f.text === '钟声从哪来？'))
  }
  const fullView = await range(reader, second.id)
  assert(fullView.works.find((w) => w.id === late.id)?.lastReply)
  assert(fullView.book.tags.includes('陆斐'))
  const cards = 'tavern/' + root.id + '?version=' + root.version
  safe(await api(reader, cards + '&chapter=' + first.id))
  assert((await api(reader, cards)).objects.some((o) => o.name === '陆斐'))
  await api(writer, 'topics/withdraw', { id: late.id, version: late.version })
  assert.deepEqual(
    (await range(reader, second.id)).works.map((w) => w.id),
    [early.id],
  )
  log('✓ 限定章节时，读者和发帖人都只看到该章内的讨论，精选不写入档案，后章内容撤回后不再返回')
}

async function switchModels(api, owner, invocations) {
  // A stale choice must not spend the author's free turn or fall through to another provider.
  const guestCatalog = await api(null, 'writing-models')
  assert.doesNotMatch(JSON.stringify(guestCatalog), /127\.0\.0\.1|grant|remaining|apiKey/u)
  const { id: modelId, model } = guestCatalog.models.find((item) => item.model === 'vision-fixture')
  const question = {
    kind: 'manuscript', mode: 'ask', modelId, model, text: '我会留下。', quote: '', evidence: [],
    history: [{ question: '收信人是谁？', answer: '阿禾' }], instruction: '@对白打磨 怎么读才顺？',
  }
  const before = invocations.length
  await api(owner, 'trial', { ...question, model: 'local-fixture' }, 409)
  await api(owner, 'trial', { ...question, modelId: 'missing' }, 409)
  await api(owner, 'trial', { ...question, apiUrl: 'http://localhost' }, 422)
  assert.equal(invocations.length, before)
  const answer = await api(owner, 'trial', question)
  assert.equal(answer.model, model)
  assert.equal(invocations.at(-1).auth, 'Bearer vision-grant')
  const prompt = invocations.at(-1).request
  assert.equal(prompt.model, model)
  assert.match(prompt.messages[0].content, /【对白打磨】/u)
  assert.deepEqual(prompt.messages.slice(1,3), [
    { role: 'user', content: '收信人是谁？' },
    { role: 'assistant', content: '阿禾' },
  ])
  assert.match(prompt.messages.at(-1).content, /我会留下/u)
  assert.doesNotMatch(JSON.stringify(prompt.messages), /\/works\/|vision-grant|workspace/u)
  assert.equal(answer.limits.default.free, 0)
  log('✓ 写作模型切换、失效选项、跨模型额度与 Pinax 写作方法及续聊')
}

async function classicReading(api, guest) {
  const root = 'classic-pass'
  const initial = await api(guest, 'home')
  const pool = arrangeIssue(initial.feed)
  const pass = pool.find(w => w.id === root)
  assert(pass?.chapters.length === 3)
  assert.deepEqual(pool.filter(w => w.sample && w.ai === 'generated').map(w => w.id), ['winter'])
  const firstIssue = initial.feed.find(w => w.id === 'tomorrow')
  assert.equal(firstIssue.chapters.length, 3)
  const checked = {}
  for (const chapter of ['rain', 'door', 'fare']) {
    const part = await api(guest, 'read/tomorrow?chapter=' + chapter)
    if (chapter === 'rain') assert.equal(part.paragraphs[0], firstIssue.excerpt)
    await api(guest, 'progress', finish(firstIssue, chapter))
    checked[readKey(firstIssue,chapter)] = 1
    for (const { worlds } of [await api(guest, 'home'), sampler(checked)]) {
      const view = worlds.tomorrow
      assert.equal(view.opening?.focus, chapter === 'rain' ? undefined : 'shen')
      const guestName = view.objects.find(o => o.id === 'guest')?.name
      assert.equal(guestName, { door:'访客', fare:'林松年' }[chapter])
      if (chapter !== 'fare') assert.doesNotMatch(JSON.stringify(view), /林松年|陆师傅/)
    }
  }
  const revisit = await api(guest, 'archive/tomorrow?version=tomorrow-1&chapter=door&include=works')
  assert.doesNotMatch(JSON.stringify(revisit), /林松年|陆师傅/)
  assert.doesNotMatch(JSON.stringify(initial.worlds[root]),/李小二|陆虞候|拨将过来|看见一所古庙/)
  const first = turnIssue(pool)
  const swapped = turnIssue([...pool, pool[0]], 1)
  assert.notEqual(first.highlights[0].id, swapped.highlights[0].id)
  assert.notDeepEqual(first.shelf.slice(0, 3), swapped.shelf.slice(0, 3))
  const combined = [...swapped.highlights, ...swapped.shelf]
  assert.deepEqual(new Set(combined), new Set(pool))
  assert.equal(combined.length, pool.length)
  const pair = pool.slice(0, 2)
  assert.equal(turnIssue(pair, 3).highlights[0], pair[1])
  assert.equal(turnIssue(pair, 4).highlights[0], pair[0])
  for (const first of [initial, sampler({})]) {
    const { objects, facts } = first.worlds['classic-feast']
    assert.deepEqual(objects.find(o => o.id === 'cao').related, ['liu'])
    assert.equal(facts.length, 0)
    assert.doesNotMatch(JSON.stringify(objects), /惟使君|落箸|雷声/)
  }
  const margin = root + '-margin'
  const door = await api(guest, 'read/' + root + '?chapter=door')
  const marks = {}
  for (const id of ['door','shelter']) {
    await api(guest,'progress',finish(pass,id))
    marks[readKey(pass,id)] = 1
    for (const view of [await api(guest,'home'), sampler(marks)]) {
      const link = view.worlds[root].facts.find(f => f.id === 'plot')
      assert.match(door.paragraphs[link.paragraph], /一个是陆虞候/)
      const paired = view.feed.find(w => w.id === margin)
      if (id === 'door') assert(!paired)
      else assert.match(paired.quotation,/却被石头靠住了/)
      // The chapter about buying wine is still unread.
      assert.doesNotMatch(JSON.stringify(view.worlds[root]),/李小二|那雪正下得紧/)
    }
  }
  const part = await api(guest,'archive/'+root+'?version='+pass.version+'&chapter=shelter&include=works')
  assert.doesNotMatch(JSON.stringify(part),/陆虞候|门外说话|庙门为什么推不开/)
  const line=part.objects.find(o=>o.id==='stone').passages[0]
  const chapter=await api(guest,'read/'+root+'?chapter='+line.chapter)
  assert.equal(chapter.paragraphs[line.paragraph], line.quote)
  assert.match(line.quote,/拨将过来靠了门/)
  log('✓ 古典选文跳读、对读的双章条件、收紧范围和器物原句定位，在线与离线一致')
}

async function readerDiscovery(api, reader, owner, writer) {
  const home = () => api(reader, 'home')
  const initial = (await home()).feed
  const socks = initial.find((w) => w.id === 'hogsmeade-mending')
  const street = initial.find((w) => w.id === 'owl-post')
  const coins = (feed) => feed.find((w) => w.id === 'three-coins')
  assert(!coins(initial).plot && !coins(initial).quotation)
  assert(!initial.some((w) => w.id === 'dudley-reply'))
  const horse = (state) => state.feed.find((w) => w.id === 'horse-at-dawn')
  const adjust = (choice) => ({ taste: { id: socks.id, version: socks.version, choice } })
  await api(reader, 'progress', finish(street, 'text'))
  assert.equal(horse(await home()).score, 0)
  const read = (status = 200) => api(reader, 'preferences', adjust('read'), status)
  await read(409)
  await api(reader, 'progress', finish(socks, 'text'))
  assert.equal(horse(await home()).score, 0)
  await read()
  const reading = horse(await home())
  assert.match(reading.reason, /本店不收成双的袜子.+怪客上门/u)
  await read()
  assert.equal(horse(await home()).score, reading.score)
  const temp = { ...reader, temp: randomUUID() }
  assert.equal(horse(await api(temp, 'home')).reason, '')
  await api(temp, 'preferences', adjust('more'), 409)
  const story = { kind: 'story', mode: 'story', instruction: '一张邮票从门缝里滑进来。' }
  await api(null, 'trial', story, 401)
  await api(temp, 'trial', story, 403)
  await api(reader, 'trial', { ...story, source: finish(socks, 'text') }, 422)
  await api(reader, 'preferences', { hideGenerated: true })
  await api(reader, 'trial', story, 403)
  await api(reader, 'preferences', { hideGenerated: false })
  await api(reader, 'preferences', adjust('more'))
  assert(horse(await home()).score > reading.score)
  await api(reader, 'preferences', adjust('less'))
  assert(horse(await home()).score < 0)
  await api(reader, 'preferences', adjust('undo'))
  assert.equal(horse(await home()).score, 0)
  await api(reader, 'preferences', { paused: true })
  await read(409)
  await api(reader, 'preferences', { paused: false })
  assert.equal(horse(await home()).score, 0)
  await read()
  await api(reader, 'preferences', { clear: true })
  assert.equal(horse(await home()).score, 0)
  const familyStory = { id: 'table', version: 'table-1' }
  const adjustFamily = (choice) => api(reader, 'preferences', { taste: { ...familyStory, choice } })
  const serials = (view) =>
    arrangeIssue(view.feed.filter((w) => ['tomorrow', 'ascension', 'table'].includes(w.id))
      .map(w => ({ ...w, sample: false })))
  const firstBatch = serials(await home()).map((w) => w.id)
  await adjustFamily('more')
  const personal = await home()
  const ranked = serials(personal)
  assert.equal(ranked[0].id, 'ascension')
  assert.match(ranked[0].reason, /我爸回了条差评.+第一人称/u)
  assert(storyIdeas(personal.feed, personal.preferences).cues.some((c) => c.name === '第一人称'))
  await adjustFamily('less')
  const fewer = serials(await home())
  assert.deepEqual(fewer.map((w) => w.id), firstBatch.filter((id) => id !== familyStory.id))
  assert(fewer.every((w) => w.score >= 0))
  await adjustFamily('undo')
  assert.deepEqual(serials(await home()).map((w) => w.id), firstBatch)
  const feed = (await home()).feed
  assert.equal(coins(feed).plot.paragraph, 3)
  assert.match(coins(feed).quotation, /多比付了三个纳特/u)
  const sampleView = sampler({ 'winter:winter-1:bells': 1, [readKey(socks, 'text')]: 2 })
  assert.deepEqual(coins(feed).plot, coins(sampleView.feed).plot)
  const [scene, bridge] = readingMoments(sampleView)
  assert.equal(scene.response.id, 'three-coins')
  assert.equal(scene.paragraph, 3)
  assert.deepEqual(bridge.links.map((o) => o.name), ['北桥', '玻璃市场'])
  assert.equal(bridge.paragraph, 5)
  assert.equal(bridge.picture.placement, 'north-bridge')
  assert.equal(sampler({}).worlds.winter.comic, undefined)
  assert.equal(sampler({ 'winter:another-edition:bells': 1 }).worlds.winter.comic, undefined)
  const plate=sampleView.worlds.winter.comic
  assert.equal(plate.placement,bridge.picture.placement)
  assert(plate.panels.every(panel=>panel.links.every(id=>sampleView.worlds.winter.objects.some(o=>o.id===id))))
  assert.match(plate.panels[1].dialogue[0].text,/迟到了/u)
  const book = stories.find(w => w.id === bridge.work.id)
  const sourceLines = splitParagraphs(book.chapters.find(ch => ch.id === plate.chapter).body)
  assert.match(sourceLines[plate.panels[0].paragraph], /拐过街角/u)
  assert.match(sourceLines[plate.panels[1].paragraph], /隔着一层白汽/u)
  // A revised edition needs a confirmed new paragraph. Zero is the first paragraph.
  scene.work.version = 'revised'
  sampleView.progress[readKey(scene.work, 'text')] = 2
  assert(!readingMoments(sampleView).some((m) => m.response))
  scene.response.parent.currentVersion = 'revised'
  scene.response.plot.currentParagraph = 0
  assert.equal(readingMoments(sampleView)[0].paragraph, 0)
  assert((await api(reader, 'read/hogsmeade-mending')).siblingIds.includes('three-coins'))
  const answers = feed.filter((w) => w.parent?.id === 'owl-post')
  assert.deepEqual(
    new Set(answers.map((w) => w.plot.kind)),
    new Set(['analysis', 'parallel_pov', 'scene_art']),
  )
  const person = (name, role = 'lead', at = '') => ({ name, role, fandom: 'HP', at })
  const issue = (people, directed = true) => ({
    ...document,
    title: '拆掉楼梯的一天',
    fandoms: ['HP'],
    tags: ['黄昏'],
    tagAt: { 黄昏: 'gate' },
    connections: { people, relationships: [{ type: 'family', directed, participants: [0, 1] }] },
  })
  const first = person('哈利·波特'),
    second = person('达力')
  const publicCast = issue([first, second], false)
  const sample = await api(owner, 'publish', publicCast)
  const late = await api(owner, 'publish', {
    ...document,
    tags: ['IF线', '门卫回忆', '看门人'],
    tagAt: { IF线: 'gate' },
    objects: [{ ...document.objects[0], aliases: ['门卫'] }, document.objects[1]],
    connections: {
      people: [{ name: '看门人', role: 'support', object: 'watch', at: 'gate' }],
      themes: [{ name: '门卫回忆' }],
    },
  })
  const family = street.entities.find((e) => e.type === 'family')
  const following = { type: 'entity', id: family.id, active: true }
  await api(reader, 'follow', following)
  const hidden = await api(writer, 'publish', issue([second, { ...first, at: 'gate' }], false))
  const directed = await api(writer, 'publish', issue([second, first]))
  const cameo = await api(writer, 'publish', issue([second, { ...first, role: 'cameo' }], false))
  const inbox = (state) => state.messages.filter((m) => m.kind === 'update')
  const one = (state, item) => state.feed.find((w) => w.id === item.id)
  const before = await home()
  assert.deepEqual([one(before, late).entities, one(before, late).tags, one(before, late).cast], [[], [], []])
  assert.match(one(before, sample).reason, /亲情/u)
  assert(!inbox(before).length)
  assert(!one(before, hidden).tags.length && one(before, hidden).entities.length === 1)
  assert.equal(one(before, cameo).score, 0)
  assert.notEqual(one(before, directed).entities.at(-1).id, family.id)
  await api(reader, 'progress', finish(hidden, 'gate'))
  await api(reader, 'progress', finish(late, 'gate'))
  const unlocked = await home()
  assert.deepEqual(one(unlocked, late).tags, ['IF', '门卫回忆', '看门人'])
  assert.equal(one(unlocked, hidden).entities.at(-1).id, family.id)
  assert.deepEqual(one(unlocked, hidden).tags, ['黄昏'])
  assert.deepEqual(
    inbox(unlocked).map((m) => m.version),
    [hidden.version],
  )
  await api(reader, 'preferences', { eraseHistory: true })
  assert(!inbox(await home()).length)
  await api(reader, 'block', following)
  assert(!one(await home(), sample))
  await api(reader, 'block', { ...following, active: false })
  const other = await api(writer, 'publish', issue([person('小哈'), second], false))
  const otherCast = one(await home(), other).entities
  const { changeAlias } = await import('../server/manageEntities.mjs')
  await changeAlias('merge', otherCast[0].id, street.entities[0].id)
  assert.equal(one(await home(), other).entities.at(-1).id, family.id)
  await changeAlias('split', otherCast[0].id)
  assert.equal(one(await home(), other).entities.at(-1).id, otherCast.at(-1).id)
  await api(writer, 'publish', issue([first, first]), 422)
  await api(writer, 'publish', issue([first, { ...second, fandom: '柯南' }]), 422)
  log('✓ 章节接读与独立插图、离线同锚、跨作者关系、出场权重、身份拆合、关注通知与清空历史')
}

async function pictureRights(api, base, owner, reader, judge, img) {
  const strip = await sharp({ create: { width: 400, height: 6701, channels: 3, background: 'white' } })
    .png()
    .toBuffer()
  const { pages } = await api(owner, 'images?comic=1', new Blob([strip], { type: 'image/png' }))
  assert(pages.length > 1 && pages.every((p) => p.width === 400 && p.height <= 4096))
  assert.equal(
    pages.reduce((sum, p) => sum + p.height, 0),
    6701,
  )
  const plate = { chapter: 'river', links: ['pier'], reference: true }
  const illustrated = {
    ...document,
    title: '断桥画记',
    images: [
      { ...plate, id: pages[0].id, placement: 'late', after: 1, conceal: true, caption: '潮水下的桥墩' },
      { ...plate, id: img.id, placement: 'early', after: 0 },
    ],
  }
  const book = await api(owner, 'publish', illustrated)
  const read = () => api(reader, 'read/' + book.id + '?version=' + book.version)
  const beforeImages = (await read()).media
  assert.deepEqual(
    beforeImages.map((p) => [p.placement, p.links]),
    [['early', []]],
  )
  await api(reader, 'progress', finish(book, 'river'))
  const visible = (await read()).media
  assert.deepEqual(
    visible.map((p) => [p.placement, p.links]),
    [
      ['early', ['pier']],
      ['late', ['pier']],
    ],
  )
  const scene = () => api(reader, 'context', { ...finish(book, 'river'), paragraph: 0 })
  const { references } = await scene()
  assert.deepEqual(
    references.map((p) => p.placement),
    ['early', 'late'],
  )
  const urls = [visible[1].url, references[1].url].map((suffix) => base + '/api/community/files/' + suffix)
  for (const [index, url] of urls.entries()) {
    const response = await fetch(url)
    assert.equal(response.headers.get('content-type'), 'image/webp')
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const { height } = await sharp(await response.arrayBuffer()).metadata()
    assert.equal(height, index ? 1000 : pages[0].height)
  }
  await api(owner, 'publish', {
    ...illustrated,
    id: book.id,
    expected: book.version,
    images: illustrated.images.map((p) => ({ ...p, reference: false })),
  })
  assert.deepEqual((await scene()).references, [])
  assert.deepEqual(
    (await read()).media.map((p) => p.placement),
    ['early', 'late'],
  )
  const issue = await api(reader, 'report', { id: book.id, reason: '核对画作署名' })
  await api(judge, 'review', { id: issue.id, decision: 'hide' })
  for (const url of urls) assert.equal((await fetch(url)).status, 404)
  await api(reader, 'read/' + book.id + '?version=' + book.version, undefined, 404)
  log(
    '✓ uncropped comic strips, image visibility, placement order, withdrawn reference and old URLs after takedown',
  )
}

async function m8Continuity(api, owner, writer, reader) {
  const full = { fork: true, ai: true, export: true, tavern: false }
  const ch1 = { id: 'm8ch1', title: '第一章 雾钟', body: '雾钟在清晨响了三声。\n石阶上还留着露水。' }
  const ch2 = { id: 'm8ch2', title: '第二章 渡口', body: '渡口没有船。\n只有一只空灯笼。' }
  const ch3 = { id: 'm8ch3', title: '第三章 密室', body: '密室的门从里面反锁着。' }
  const serialV1 = await api(owner, 'publish', {
    title: '雾钟连载',
    kind: 'world',
    ai: 'human',
    complete: false,
    chapters: [ch1, ch2],
    objects: [
      { id: 'bell', kind: 'concept', name: '雾钟', text: '清晨报时的铜钟。', at: 'm8ch1' },
      { id: 'ferry', kind: 'place', name: '旧渡口', text: '荒废已久的渡口。', at: 'm8ch2' },
    ],
    facts: [],
    policy: full,
  })
  // Reader finishes Ch1 & Ch2 on V1
  await api(reader, 'progress', { id: serialV1.id, version: serialV1.version, chapter: 'm8ch1' })
  await api(reader, 'progress', { id: serialV1.id, version: serialV1.version, chapter: 'm8ch2' })
  // Writer forks V1 Ch1 paragraph 0
  await api(writer, 'progress', { id: serialV1.id, version: serialV1.version, chapter: 'm8ch1' })
  const oldFork = await api(writer, 'publish', {
    world: serialV1.id,
    kind: 'side_story',
    mode: 'alternative',
    title: '雾钟未响',
    ai: 'human',
    diff: ['清晨没有钟声'],
    from: {
      id: serialV1.id,
      version: serialV1.version,
      chapter: 'm8ch1',
      paragraph: 0,
      quote: '雾钟在清晨响了三声。',
    },
    chapters: [{ id: 'f1', title: '雾钟未响', body: '那天清晨雾钟安静无声。' }],
    policy: full,
  })
  // Author publishes V2 appending Ch3 (Ch1 & Ch2 unchanged)
  const serialV2 = await api(owner, 'publish', {
    id: serialV1.id,
    expected: serialV1.version,
    title: '雾钟连载',
    kind: 'world',
    ai: 'human',
    complete: false,
    chapters: [ch1, ch2, ch3],
    objects: [
      { id: 'bell', kind: 'concept', name: '雾钟', text: '清晨报时的铜钟。', at: 'm8ch1' },
      { id: 'ferry', kind: 'place', name: '旧渡口', text: '荒废已久的渡口。', at: 'm8ch2' },
      { id: 'vault', kind: 'place', name: '隐藏密室', text: '第三章才揭露的密室。', at: 'm8ch3' },
    ],
    facts: [],
    policy: full,
  })
  // Reader on V2 inherits Ch1 & Ch2 progress & archive, while Ch3 stays locked
  const readerHome = await api(reader, 'home')
  const v2Card = readerHome.feed.find((w) => w.id === serialV1.id)
  assert.equal(v2Card.version, serialV2.version)
  assert.deepEqual(
    v2Card.chapters.map((c) => c.read),
    [true, true, false],
  )
  const archiveIds = readerHome.worlds[serialV1.id].objects.map((o) => o.id)
  assert(archiveIds.includes('bell') && archiveIds.includes('ferry') && !archiveIds.includes('vault'))
  // New reader finishes V2 Ch1 -> sees V1 same-paragraph fork in feed & read().siblingIds
  const newcomer = { guest: randomUUID() }
  await api(newcomer, 'progress', { id: serialV2.id, version: serialV2.version, chapter: 'm8ch1' })
  const v2ReadCh1 = await api(newcomer, 'read/' + serialV2.id + '?chapter=m8ch1')
  assert(v2ReadCh1.siblingIds.includes(oldFork.id))
  assert((await api(newcomer, 'home')).feed.some((w) => w.id === oldFork.id))
  // Halfway reading position in Ch2 persists without marking Ch2 read or unlocking Ch2 archive
  await api(newcomer, 'position', {
    id: serialV2.id,
    version: serialV2.version,
    chapter: 'm8ch2',
    paragraph: 0,
    ratio: 0.45,
  })
  const newcomerHome = await api(newcomer, 'home')
  assert.equal(newcomerHome.positions[serialV2.id]?.chapter, 'm8ch2')
  assert.equal(newcomerHome.positions[serialV2.id]?.paragraph, 0)
  const newcomerCard = newcomerHome.feed.find((w) => w.id === serialV2.id)
  assert.equal(newcomerCard.chapters[1].read, false)
  assert(!newcomerHome.worlds[serialV2.id].objects.some((o) => o.id === 'ferry'))
  // Draft idempotent save (lost response retry + follow-up typing) vs genuine conflict
  const draftId = randomUUID()
  const m1 = randomUUID()
  const m2 = randomUUID()
  const m3 = randomUUID()
  const baseDraft = { title: '离线草稿', chapters: [{ id: 'd1', title: '一', body: '第一句。' }] }
  const d1 = await api(writer, 'drafts', { id: draftId, revision: 0, mutationId: m1, content: baseDraft })
  assert.equal(d1.revision, 1)
  // Retry same mutationId after simulated lost response -> 200 idempotent
  const d1Retry = await api(writer, 'drafts', {
    id: draftId,
    revision: 0,
    mutationId: m1,
    content: baseDraft,
  })
  assert.equal(d1Retry.revision, 1)
  // Follow-up edit after simulated lost response -> 200 advances cleanly
  const d2 = await api(writer, 'drafts', {
    id: draftId,
    revision: 0,
    mutationId: m2,
    previousMutationId: m1,
    content: { ...baseDraft, chapters: [{ id: 'd1', title: '一', body: '第一句。第二句。' }] },
  })
  assert.equal(d2.revision, 2)
  // True concurrent edit from stale revision without matching previousMutationId -> 409
  await api(
    writer,
    'drafts',
    {
      id: draftId,
      revision: 1,
      mutationId: m3,
      content: { ...baseDraft, chapters: [{ id: 'd1', title: '一', body: '另一台设备的改动。' }] },
    },
    409,
  )
  await api(writer, 'drafts/remove', { id: draftId, revision: 2 })
  log(
    '✓ M8 continuity: serial chapter inheritance, cross-version forks, halfway position, idempotent draft saves',
  )
}

async function m9WorldReading(api, owner, img, files) {
  const full = { fork: true, ai: true, export: true, tavern: false }
  const c1 = {
    id: 'm9c1',
    title: '第一章 玻璃市场',
    body: '李维德在玻璃市场捡到了一把黄铜钥匙。\n摊贩低声说起旧钟楼的事。',
  }
  const c2 = {
    id: 'm9c2',
    title: '第二章 钟楼回声',
    body: '李维德带着黄铜钥匙走进钟楼。\n玻璃市场的灯火在远处亮起。',
  }
  const world = await api(owner, 'publish', {
    title: '玻璃市场测试卷',
    kind: 'world',
    ai: 'human',
    complete: false,
    map: img.id,
    mapAt: 'm9c1',
    chapters: [c1, c2],
    objects: [
      {
        id: 'liweide',
        kind: 'person',
        name: '李维德',
        text: '年轻的学徒。',
        at: 'm9c1',
        related: ['glass_market'],
      },
      {
        id: 'glass_market',
        kind: 'place',
        name: '玻璃市场',
        text: '覆霜穹顶下的集市。',
        at: 'm9c1',
        x: 42,
        y: 58,
      },
      { id: 'bell_event', kind: 'event', name: '停钟报时', text: '怀钟响了三下。', at: 'm9c1', related: ['glass_market'] },
      { id: 'brass_key', kind: 'concept', name: '黄铜钥匙', text: '不知能开哪扇门的旧钥匙。', at: 'm9c1' },
      {
        id: 'secret_tower',
        kind: 'place',
        name: '钟楼',
        text: '第二章才揭露的钟楼。',
        at: 'm9c2',
        x: 70,
        y: 30,
      },
    ],
    facts: [
      {
        id: 'f1',
        subject: 'liweide',
        object: 'glass_market',
        text: '在玻璃市场初遇旧钥匙',
        at: 'm9c1',
        knownBy: ['liweide'],
      },
      {
        id: 'f2',
        subject: 'liweide',
        object: 'secret_tower',
        text: '第二章才解锁的钟楼秘密',
        at: 'm9c2',
        knownBy: ['liweide'],
      },
    ],
    images: [
      {
        id: img.id,
        placement: 'market_pic',
        chapter: 'm9c1',
        after: 0,
        links: ['glass_market', 'brass_key'],
        caption: '冬季的玻璃市场',
      },
    ],
    policy: full,
  })
  const explorer = { guest: randomUUID() }
  // Before reading Ch1, spoiler-gated Ch1 objects are still locked
  const snapshot = async () => (await api(explorer, 'home')).worlds[world.id]
  assert(!JSON.stringify(await snapshot()).includes('market_pic'))
  const beforeCh1 = await api(explorer, 'read/' + world.id + '?chapter=m9c1')
  assert(!beforeCh1.references?.objects?.some((o) => o.id === 'secret_tower'))
  // Finish Ch1 -> glass_market, liweide, brass_key auto-projected with map, picture, and itinerary/passages; Ch2 secret still locked
  await api(explorer, 'progress', { id: world.id, version: world.version, chapter: 'm9c1' })
  const line = (await snapshot()).objects.find((o) => o.id === 'glass_market').passages[0]
  assert.equal(line.paragraph, 0)
  assert.equal(line.picture.placement, 'market_pic')
  const thumb = await fetch(files + line.picture.thumbnail)
  assert.equal(thumb.headers.get('content-type'), 'image/webp')
  assert((await thumb.arrayBuffer()).byteLength)
  const afterCh1 = await api(explorer, 'read/' + world.id + '?chapter=m9c1')
  assert(afterCh1.references?.map)
  assert.equal(afterCh1.references.pictures.length, 1)
  assert.deepEqual(afterCh1.references.facts[0].knownBy, ['liweide'])
  assert(afterCh1.references.objects.some((o) => o.id === 'bell_event'))
  const market = afterCh1.references.objects.find((o) => o.id === 'glass_market')
  const keyObj = afterCh1.references.objects.find((o) => o.id === 'brass_key')
  const hero = afterCh1.references.objects.find((o) => o.id === 'liweide')
  assert(
    market &&
      market.x === 42 &&
      market.pictures.length === 1 &&
      market.pictures[0].caption === '冬季的玻璃市场',
  )
  assert(keyObj && keyObj.passages.some((p) => p.chapter === 'm9c1' && p.paragraph === 0))
  assert(hero && hero.unlockedHere === true && hero.passages[0].places.some((pl) => pl.id === 'glass_market'))
  assert(!afterCh1.references.objects.some((o) => o.id === 'secret_tower'))
  assert(!afterCh1.references.facts.some((f) => f.id === 'f2'))
  // Reading Ch2 before finishing Ch2 -> item & hero carry Ch1 prior passages, Ch2 secret still locked
  const duringCh2 = await api(explorer, 'read/' + world.id + '?chapter=m9c2')
  const keyInCh2 = duringCh2.references.objects.find((o) => o.id === 'brass_key')
  assert(keyInCh2 && keyInCh2.passages.length === 1 && keyInCh2.passages[0].chapter === 'm9c1')
  assert(!duringCh2.references.objects.some((o) => o.id === 'secret_tower'))
  // Finish Ch2 -> Ch2 secret place & fact unlock with unlockedHere=true, item now shows both Ch1 and Ch2 appearances
  await api(explorer, 'progress', { id: world.id, version: world.version, chapter: 'm9c2' })
  const afterCh2 = await api(explorer, 'read/' + world.id + '?chapter=m9c2')
  assert(afterCh2.references.objects.some((o) => o.id === 'secret_tower' && o.unlockedHere === true))
  assert(afterCh2.references.facts.some((f) => f.id === 'f2' && f.unlockedHere === true))
  const keyAfterCh2 = afterCh2.references.objects.find((o) => o.id === 'brass_key')
  assert.equal(keyAfterCh2.passages.length, 2)
  log(
    '✓ M9 world reading: inline entity projection, place map+pictures, item prior passages, itinerary & progressive unlock',
  )
}

async function m10VisualConsistency(api, owner, reader, img, invocations) {
  const full = { fork: true, ai: true, export: true, tavern: false }
  const c1 = { id: 'm10c1', title: '第一章 玻璃穹顶', body: '雪光照在玻璃大厅的铸铁吊灯上。' }
  const world = await api(owner, 'publish', {
    title: '视觉一致测试卷',
    kind: 'world',
    ai: 'human',
    complete: true,
    chapters: [c1],
    objects: [
      {
        id: 'glass_hall',
        kind: 'place',
        name: '玻璃大厅',
        text: '城中最高的冬季花房。',
        visual: '覆霜拱形玻璃穹顶，铸铁吊灯与潮湿石砖',
        at: 'm10c1',
      },
    ],
    facts: [],
    images: [
      {
        id: img.id,
        placement: 'hall_ref',
        chapter: 'm10c1',
        after: 0,
        links: ['glass_hall'],
        reference: true,
        caption: '玻璃大厅全景',
      },
    ],
    policy: full,
  })
  await api(reader, 'progress', { id: world.id, version: world.version, chapter: 'm10c1' })
  const ctx = await api(reader, 'context', {
    id: world.id,
    version: world.version,
    chapter: 'm10c1',
    paragraph: 0,
  })
  const hall = ctx.objects.find((o) => o.id === 'glass_hall')
  assert.equal(hall.visual, '覆霜拱形玻璃穹顶，铸铁吊灯与潮湿石砖')
  assert.deepEqual(ctx.references[0].links, ['glass_hall'])
  const draftId = randomUUID()
  const saved = await api(reader, 'drafts', {
    id: draftId,
    revision: 0,
    content: {
      title: '大厅冬夜',
      kind: 'illustration',
      world: world.id,
      related: ['glass_hall'],
      from: { id: world.id, version: world.version, chapter: 'm10c1', paragraph: 0, quote: c1.body },
      chapters: [{ id: 'ch1', title: '大厅冬夜', body: '' }],
    },
  })
  const beforeCalls = invocations.length
  const job = await api(reader, 'visual', {
    id: randomUUID(),
    draft: draftId,
    revision: saved.revision,
    chapter: 'ch1',
    kind: 'draw',
    after: null,
    hash: createHash('sha256').update(c1.body).digest('hex'),
    reference: { placement: 'hall_ref' },
    selected: ['glass_hall'],
    instruction: '雪夜柔光',
  })
  assert.equal(job.state, 'ready')
  const sent = JSON.stringify(invocations.slice(beforeCalls))
  assert(sent.includes('覆霜拱形玻璃穹顶，铸铁吊灯与潮湿石砖'))
  await api(reader, 'drafts/remove', saved)
  log('✓ M10 visual consistency: visual canon anchor, linked authorized reference, consistent drawing prompt')
}

async function m11m12Studio(api, owner, writer, reader) {
  const full = { fork: true, ai: true, export: true, tavern: false }
  const c1 = { id: 'm12c1', title: '第一章 钟表街', body: '钟表街的雨停在午夜。\n门牌上挂着铜灯。' }
  const world = await api(owner, 'publish', {
    title: '桌面协同测试卷',
    kind: 'world',
    ai: 'human',
    complete: false,
    chapters: [c1],
    objects: [],
    facts: [],
    policy: full,
  })
  await api(reader, 'progress', { id: world.id, version: world.version, chapter: 'm12c1' })
  await api(writer, 'progress', { id: world.id, version: world.version, chapter: 'm12c1' })
  // Reader posts paragraph comment -> author message includes comment id & snippet
  const comment = await api(reader, 'comments', {
    id: world.id,
    version: world.version,
    chapter: 'm12c1',
    paragraph: 0,
    reply: null,
    text: '这句午夜停雨很有画面感！',
    quote: false,
    spoilerAt: '',
  })
  const ownerHome = await api(owner, 'home')
  const msg = ownerHome.messages.find((m) => m.comment === comment.id)
  assert(msg && msg.paragraph === 0 && msg.snippet.includes('午夜停雨'))
  // Writer publishes a fork with export enabled
  const fork = await api(writer, 'publish', {
    world: world.id,
    kind: 'side_story',
    mode: 'free',
    title: '铜灯下的雨',
    ai: 'human',
    from: {
      id: world.id,
      version: world.version,
      chapter: 'm12c1',
      paragraph: 0,
      quote: '钟表街的雨停在午夜。',
    },
    chapters: [{ id: 'f1', title: '铜灯下的雨', body: '铜灯在雨停之后才亮起来。' }],
    policy: full,
  })
  // Non-owner cannot access /studio/:world
  await api(writer, 'studio/' + world.id, undefined, 403)
  // Owner gets aggregated chapter feedback, forks count, and creations
  const studio = await api(owner, 'studio/' + world.id)
  assert.equal(studio.chapters[0].comments.length, 1)
  assert.equal(studio.chapters[0].comments[0].id, comment.id)
  assert.equal(studio.chapters[0].forks, 1)
  assert(studio.creations.some((c) => c.id === fork.id && c.allowExport === true))
  log('✓ M11 & M12: direct comment message targeting & desktop creator studio aggregation')
}

async function fanPublishing(api, owner, writer, reader, invocations, png) {
  const policy = { fork: true, ai: true, export: true, tavern: false }
  const fandoms = ['哈利·波特', '名侦探柯南', 'Light Rail']
  for (const id of ['Harry Potter', '柯南', 'Light Rail'])
    await api(reader, 'follow', { type: 'fandom', id, active: true })
  const ch = { id: 'station', title: '站台', body: '钟响了。\n猫头鹰飞出了车厢。\n雪停了。' }
  const doc = {
    kind: 'world',
    title: '午夜列车',
    ai: 'human',
    complete: false,
    policy,
    chapters: [ch],
    fandoms: ['HP', '哈利波特', '柯南', 'LightRail'],
  }
  const first = await api(owner, 'publish', doc)
  const home = await api(reader, 'home')
  const work = home.feed.find((w) => w.id === first.id)
  assert.equal(work.world, first.id)
  assert.deepEqual(work.fandoms, fandoms)
  assert.equal(home.messages.filter((m) => m.version === first.version).length, 1)
  assert.match(work.reason, /关注了/)
  const source = { ...finish(first, ch.id), paragraph: 1 }
  await api(reader, 'position', { ...source, ratio: 0.42 })
  await api(writer, 'progress', finish(first, ch.id))
  const note = await api(writer, 'comments', {
    ...source,
    reply: null,
    text: '信呢？',
    quote: false,
    spoilerAt: '',
  })
  const branch = await api(writer, 'publish', {
    kind: 'side_story',
    title: '回信',
    world: first.id,
    from: { ...source, quote: '猫头鹰飞出了车厢。' },
    ai: 'human',
    policy,
    fandoms: ['指环王'],
    chapters: [{ id: 'reply', title: '回信', body: '它把信留在座位上了。' }],
  })
  const fork = await api(owner, 'read/' + branch.id)
  assert.deepEqual(fork.fandoms, [...fandoms, '魔戒'])
  assert.equal(fork.attribution[0].version, first.version)
  await api(owner, 'progress', finish(branch, 'reply'))
  const exportPath = 'export/' + branch.id + '?studio=' + first.id + '&version=' + branch.version
  assert.equal((await api(owner, exportPath)).work.chapters[0].body, '它把信留在座位上了。')
  await api(writer, exportPath, undefined, 403)
  const owned = await api(owner, 'own/' + first.id)
  owned.chapters[0].body = '雪下了一夜。\n' + ch.body
  const second = await api(owner, 'publish', owned)
  const revised = await api(owner, 'read/' + first.id)
  assert(revised.siblingIds.includes(branch.id))
  assert.equal(revised.branchPoints[branch.id], 2)
  assert.equal(revised.comments[0].paragraph, 2)
  assert.equal(revised.comments[0].sourceVersion, first.version)
  assert.equal(revised.comments[0].id, note.id)
  const pos = (await api(reader, 'home')).positions[first.id]
  assert.deepEqual([pos.paragraph, pos.ratio, pos.snippet], [2, null, '猫头鹰飞出了车厢。'])
  const studio = await api(owner, 'studio/' + first.id)
  assert.equal(studio.chapters[0].comments[0].passage, pos.snippet)
  assert.equal(studio.chapters[0].forks, 1)
  const changed = await api(writer, 'own/' + branch.id)
  changed.policy.export = false
  await api(writer, 'publish', changed)
  await api(owner, exportPath, undefined, 409)
  assert.equal((await api(owner, 'studio/' + first.id)).creations[0].allowExport, false)
  const saved = await api(owner, 'publish', {
    ...owned,
    expected: second.version,
    chapters: [{ ...ch, body: ch.body + '\n' + ch.body }],
  })
  const split = await api(owner, 'studio/' + saved.id)
  assert.equal(split.history[0].id, note.id)
  assert.equal(split.chapters[0].comments.length, 0)
  assert.equal(split.chapters[0].forks, 0)
  assert.equal((await api(reader, 'home')).positions[first.id].paragraph, null)
  assert.equal((await api(writer, 'read/' + first.id + '?version=' + first.version)).comments[0].id, note.id)
  await api(reader, 'progress', finish(saved, ch.id))
  await api(reader, 'preferences', { eraseHistory: true })
  const cleared = await api(reader, 'home')
  assert.deepEqual(cleared.positions, {})
  assert.deepEqual(cleared.progress, {})
  await api(reader, 'block', { type: 'fandom', id: 'HP', active: true })
  const muted = await api(reader, 'home')
  assert(!muted.feed.some((w) => w.fandoms.includes('哈利·波特')))
  assert(!muted.messages.some((m) => m.work === first.id))
  assert(!muted.follows.some((f) => f.type === 'fandom' && f.id === '哈利·波特'))
  const trial = {
    text: '雪停了。',
    mode: 'continue',
    instruction: '接一句。',
    style: '',
    premise: '',
    before: '',
    after: '',
    fandoms,
  }
  await api(writer, 'trial', trial)
  assert(JSON.stringify(invocations.at(-1).request).includes(fandoms.join(' × ')))
  log('✓ 多 IP 独立投稿、同圈联动、屏蔽、原句迁移、历史反馈、授权变更与试读上下文')
  const upload = () => api(owner, 'images', new Blob([png], { type: 'image/png' }))
  const cover = {
    id: (await upload()).id,
    placement: 'station-art',
    chapter: ch.id,
    caption: '站台上',
    reference: true,
  }
  const illustrated = { ...doc, title: '站台来信', images: [cover] }
  const original = await api(owner, 'publish', illustrated)
  await api(writer, 'progress', finish(original, ch.id))
  const from = { ...finish(original, ch.id), placement: cover.placement, paragraph: null }
  const text = {
    kind: 'side_story',
    title: '信封上的地址',
    world: original.id,
    from,
    policy,
    ai: 'human',
    chapters: [{ ...ch, body: '信里是一只白色的纸鹤。' }],
  }
  await api(writer, 'publish', { ...text, from: { ...from, paragraph: 1, quote: '猫头鹰飞出了车厢。' } }, 422)
  const creation = await api(writer, 'publish', text)
  const own = await api(writer, 'own/' + creation.id)
  assert.equal(own.from.placement, cover.placement)
  assert.equal(own.from.quote, '')
  assert.equal((await api(writer, 'read/' + creation.id)).parent.placement, cover.placement)
  const draft = await api(writer, 'drafts', {
    id: randomUUID(),
    revision: 0,
    content: { ...text, kind: 'illustration', chapters: [{ ...ch, body: '' }] },
  })
  const draw = {
    id: randomUUID(),
    draft: draft.id,
    revision: draft.revision,
    chapter: ch.id,
    kind: 'draw',
    after: null,
    includeFandoms: true,
    hash: createHash('sha256').update('').digest('hex'),
    reference: { placement: from.placement },
    instruction: '清晨的火车站，俯视。',
  }
  const start = invocations.length
  const job = await api(writer, 'visual', draw)
  assert.equal(job.state, 'ready')
  assert.equal(job.details.quote, '')
  const calls = JSON.stringify(invocations.slice(start))
  assert(!calls.includes('猫头鹰飞出了车厢。'))
  assert(calls.includes('清晨的火车站'))
  await api(owner, 'publish', {
    ...illustrated,
    id: original.id,
    expected: original.version,
    images: [{ ...cover, id: (await upload()).id }],
  })
  assert(!(await api(owner, 'read/' + original.id)).siblingIds.includes(creation.id))
  const historical = await api(owner, 'read/' + original.id + '?version=' + original.version)
  assert(historical.siblingIds.includes(creation.id))
  assert.equal(historical.media[0].reference, false)
  await api(writer, 'visual', { ...draw, id: randomUUID() }, 403)
  await api(writer, 'drafts/remove', draft)
  log('✓ 章首插画起稿、无原句试画、换图保留原出处与撤回跨版参考')
}

async function privateRelay(api, db, author, other) {
  const binding = randomUUID(),
    chapter = randomUUID()
  const path = 'private/' + binding + '/'
  const send = (item, status) => api(author, path + 'send', item, status)
  const receive = (item, side, status) => api(author, path + 'accept', { id: item.id, side }, status)
  const payload = (body) => ({
    bookTitle: '接力私稿',
    title: '第七章',
    body,
    units: [{ id: 'unit', nodes: [['node', body.length]] }],
  })
  const draft = {
    id: randomUUID(),
    chapter,
    side: 'desktop',
    base: null,
    after: null,
    open: true,
    payload: payload('钟停了。'),
  }
  await api(null, 'private', undefined, 401)
  const original = await send(draft)
  assert.deepEqual(await send(draft), original)
  assert.equal((await api(author, 'private')).used, original.bytes)
  await send({ ...draft, payload: payload('另一个末尾') }, 409)
  await send({ ...draft, payload: { ...draft.payload, notes: '不能进入队列' } }, 422)
  await api(other, path + 'content/' + draft.id, undefined, 404)
  await api(other, path + 'close', {}, 404)
  assert.deepEqual(await api(author, path + 'content/' + draft.id), draft.payload)
  await receive(draft, 'desktop', 409)
  await receive(draft, 'phone')
  assert.equal((await receive(draft, 'phone')).status, 'received')
  await api(author, path + 'content/' + draft.id, undefined, 410)
  const edit = {
    id: randomUUID(),
    chapter,
    side: 'phone',
    base: draft.id,
    after: null,
    payload: payload('摆锤停了。'),
  }
  const next = {
    ...edit,
    id: randomUUID(),
    chapter: randomUUID(),
    base: null,
    after: chapter,
    payload: { ...payload('钟楼里亮着灯。'), title: '第八章' },
  }
  await send(edit)
  await send(next)
  await receive(next, 'desktop', 409)
  await receive(edit, 'desktop')
  assert.equal((await send(edit)).status, 'received')
  await receive(next, 'desktop')
  const bytes = await sharp({ create: { width: 12, height: 16, channels: 3, background: 'red' } })
    .png()
    .toBuffer()
  const hash = createHash('sha256').update(bytes).digest('hex')
  const image = { hash, size: bytes.length, type: 'image/png' }
  const revised = (from) => ({
    ...from,
    id: randomUUID(),
    base: from.id,
    after: null,
    payload: {
      ...from.payload,
      pictures: [{ ...image, placements: [{ placement: randomUUID(), after: 0, caption: '私密灯影' }] }],
    },
  })
  const a = revised(edit),
    b = revised(next)
  const stage = { id: a.id, side: 'phone', files: [image] }
  const originalFile = path + 'original/' + hash
  const get = (row) => path + 'original/' + row.id + '/' + hash
  assert.deepEqual((await api(author, path + 'stage', stage)).missing, [hash])
  await api(other, path + 'stage', stage, 404)
  await send(a, 409)
  await api(author, originalFile, new Blob([Buffer.alloc(bytes.length)], image), 422)
  await api(author, originalFile, new Blob([bytes], image))
  assert.deepEqual((await api(author, path + 'stage', stage)).missing, [])
  assert.equal((await api(author, 'private')).used, bytes.length)
  const firstImage = await send(a)
  const secondImage = await send(b)
  assert.equal((await api(author, 'private')).used, bytes.length + firstImage.bytes + secondImage.bytes)
  await api(other, get(a), undefined, 404)
  await api(other, get(a) + '?preview=1', undefined, 404)
  const shown = await api(author, get(a) + '?preview=1')
  assert.equal((await sharp(shown).metadata()).format, 'webp')
  await api(author, path + 'content/' + a.id, undefined, 409)
  assert.deepEqual((await api(author, path + 'content/' + a.id + '?pictures=1')).pictures, a.payload.pictures)
  await receive(a, 'desktop', 409)
  const accept = (row) => api(author, path + 'accept', { id: row.id, side: 'desktop', pictures: [hash] })
  await accept(a)
  await api(author, get(a), undefined, 404)
  await api(author, get(a) + '?preview=1', undefined, 404)
  assert.deepEqual(await api(author, get(b)), bytes)
  await accept(b)
  assert.equal((await api(author, 'private')).used, 0)
  const { loadBytes } = await import('../server/privateFiles.mjs')
  const file = { binding, id: hash, digest: hash, bytes: bytes.length }
  await assert.rejects(loadBytes(file), { httpStatus: 410 })
  await api(author, path + 'stage', { ...stage, id: randomUUID() })
  await api(author, originalFile, new Blob([bytes], image))
  await db.query('UPDATE private_originals SET staged_until=now() WHERE binding=$1', [binding])
  assert.equal((await api(author, 'private')).used, 0)
  await assert.rejects(loadBytes(file), { httpStatus: 410 })
  edit.id = a.id
  next.id = b.id
  const another = { ...edit, id: randomUUID(), base: edit.id }
  await send(another)
  await db.query('UPDATE private_transfers SET bytes=$1 WHERE id=$2', [100 * 1024 * 1024, another.id])
  await send({ ...next, id: randomUUID(), base: next.id, after: null }, 413)
  await db.query("UPDATE private_transfers SET expires_at=now()-interval '1 day' WHERE id=$1", [another.id])
  assert.equal((await api(author, 'private')).used, 0)
  await send(another, 410)
  const last = { ...another, id: randomUUID() }
  await send(last)
  const before = (await db.query('SELECT * FROM private_transfers WHERE binding=$1', [binding])).rows
  assert.doesNotMatch(JSON.stringify(before), /钟楼|摆锤|私稿/)
  assert((await api(author, path + 'close', {})).cleared)
  assert.equal((await db.query('SELECT * FROM private_transfers WHERE binding=$1', [binding])).rowCount, 0)
  assert.equal((await api(author, 'private')).bindings.length, 0)
  await send(draft, 410)
  await send(last, 410)
  const { loadTransfer } = await import('../server/privateFiles.mjs')
  await assert.rejects(loadTransfer(before.find((r) => r.id === last.id)), { httpStatus: 410 })
  log('✓ 私稿双端接力、拒绝跨账号、续章顺序、配额、重试、到期及关闭后旧回执不可取稿')
}
