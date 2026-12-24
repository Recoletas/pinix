import { strict as assert } from 'node:assert'
import { log } from 'node:console'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

export async function verifyRelease({ base, api, owner, writer }) {
  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    serviceWorkers: 'block',
  })
  const login = await context.request.post(base + '/api/community/login', {
    headers: { 'X-Pinix-Browser': 'guest' },
    data: { email: writer.email, password: writer.password },
  })
  assert.equal(login.status(), 200)
  const page = await context.newPage()
  page.setDefaultTimeout(6500)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const label = (name) => page.getByLabel(name, { exact: true })
  const wait = (name) => page.getByText(name, { exact: true }).first().waitFor()
  const shot = async (name) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.PINIX_SCREENSHOTS)
      await page.screenshot({ path: process.env.PINIX_SCREENSHOTS + '/' + name + '.png' })
  }
  const requests = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/community/')) requests.push(r)
  })
  page.on('pageerror', log)
  try {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(base + '/phone.html#/')
    const phone = page.frameLocator('iframe[title="Pinix"]')
    await phone.locator('.feature-main').first().waitFor()
    assert.equal(await phone.locator('html').evaluate((el) => el.clientWidth), 390)
    await click('世界')
    const gallery = phone.locator('.world-picker')
    await gallery.waitFor()
    assert.doesNotMatch(await gallery.innerText(), /赫敏|北桥|三个纳特/)
    assert.equal(await gallery.getByText('圈子', { exact: true }).count(), 0)
    await gallery.locator('.world-title').filter({ hasText: '铅青时分' }).click()
    await phone.locator('.moment').waitFor()
    await label('手机尺寸').selectOption({ index: 0 })
    await page.getByTitle('切换夜间').click()
    await phone.locator('html.theme-dark').waitFor()
    assert.equal(await phone.locator('html').evaluate((el) => el.clientWidth), 320)
    assert.doesNotMatch(await phone.locator('.moment').innerText(), /北桥|停钟报时/)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + '/#/worlds')
    const winter = page.locator('.world-title').filter({ hasText: '铅青时分' })
    await winter.waitFor()
    assert.doesNotMatch(await page.locator('.moments').innerText(), /赫敏|北桥|三个纳特/)
    await page.goto(base + '/#/worlds?tab=世界')
    const atlas = page.getByRole('link', { name: '铅青时分地图' })
    await page.locator('.world-entry').first().waitFor()
    assert.equal(await atlas.count(), 0)
    await page.goto(base + '/#/read/winter/bells')
    await page.locator('.prose').last().evaluate(p => p.scrollIntoView({ block: 'center' }))
    await page.locator('.response').first().waitFor()
    await page.goto(base + '/#/worlds')
    await winter.click()
    await page.waitForURL('**/#/world/winter')
    await page.goBack()
    await winter.click()
    await page.locator('.same-chapter .origin').click()
    await page.locator('p.prose:focus').waitFor()
    assert.match(page.url(), /p=6/)
    await page.goBack()
    await click('北桥')
    await page.locator('.atlas-pin').filter({ hasText: '玻璃市场' }).click()
    await wait('停钟报时')
    await click('相关插图')
    await click('放大早市，钟响之前')
    await page.getByRole('button', { name: /回到原句/ }).last().click()
    await page.locator('p.prose:focus').waitFor()
    assert.match(page.url(), /p=5/)
    await page.goto(base + '/#/worlds?tab=世界')
    await atlas.click()
    const drawing = page.locator('.atlas-art.available')
    await drawing.waitFor()
    const scale = () => drawing.evaluate(el => new DOMMatrix(el.style.transform).a)
    const startScale = await scale()
    await click('放大')
    assert.ok((await scale()) > startScale)
    await page.getByRole('button', { name: '缩小', exact: true }).click()
    assert.equal(await scale(), startScale)
    await click('查看全图')
    assert.ok(await page.getByRole('button', { name: '缩小', exact: true }).isDisabled())
    const finished = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().postDataJSON()?.chapter === 'letters' && r.ok())
    await page.goto(base + '/#/read/winter/letters')
    await page.locator('.prose').last().evaluate(p => p.scrollIntoView({ block: 'center' }))
    await finished
    await page.goto(base + '/#/settings?study=1')
    await click('开始本机试读记录')
    await page.goto(base + '/#/')
    const lead = page.locator('.front .feature-main').first()
    await lead.locator('img').evaluate((img) => img.decode())
    await shot('phone-curated')
    await lead.click()
    const finish = async () => {
      await page
        .locator('.prose')
        .last()
        .evaluate((p) => p.scrollIntoView({ block: 'center' }))
      await page.locator('.response').first().waitFor()
    }
    await finish()
    await page.emulateMedia({ colorScheme: 'dark' })
    await page
      .locator('.response img')
      .first()
      .evaluate((img) => img.decode())
    await page
      .locator('.prose')
      .last()
      .evaluate((e) => e.scrollIntoView({ block: 'start' }))
    await shot('phone-continuation')
    const art = page.locator('.response').filter({ hasText: '三个纳特' })
    assert.match(await page.locator('.response').first().innerText(), /手套上的两只耗子/u)
    await art.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 42))
    const pos = await art.boundingBox()
    await page.touchscreen.tap(pos.x + pos.width / 2, pos.y + pos.height / 2)
    await wait('回到原句')
    await page.goBack()
    await art.waitFor()
    await page.waitForFunction(y => {
      const link = [...document.querySelectorAll('.response')].find(el => el.innerText.includes('三个纳特'))
      return link && Math.abs(link.getBoundingClientRect().top - y) <= 8
    }, pos.y)
    await art.click()
    await page.getByText('回到原句', { exact: true }).click()
    await page.locator('.recalled').waitFor()
    assert.match(await page.locator('.recalled').innerText(), /多比付了三个纳特/u)
    await page.goto(base + '/#/worlds?book=hogsmeade-mending')
    const scene = page.locator('.moment').filter({hasText:'三个纳特'})
    await scene.locator('img').evaluate(img=>img.decode())
    await shot('phone-moment')
    await scene.locator('.source a').click()
    await page.locator('p.prose:focus').waitFor()
    assert.match(await page.locator('p.prose:focus').innerText(), /多比付了三个纳特/u)
    await page.goto(base + '/#/read/owl-post/text')
    await finish()
    await page.locator('.response').filter({ hasText: '达力的回信' }).click()
    await wait('回到原句')
    await page.goBack()
    await page.locator('.response').first().waitFor()
    await page.waitForFunction(
      () => document.querySelector('.response')?.getBoundingClientRect().top < innerHeight,
    )
    await page.goto(base + '/#/worlds?tab=关系')
    await page.locator('.topics .listing').filter({ hasText: '亲情' }).click()
    assert.equal(await page.locator('.topics .piece').count(), 3)
    await page.goto(base + '/#/settings')
    await wait('试读记录')
    const notes = await page.evaluate(() =>
      JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('pinix.study:')))),
    )
    assert.equal(notes.lead, 1)
    assert.equal(notes.branch, 3) // Two visits to the illustration, one to the continuation.
    assert(!JSON.stringify(notes).includes('owl-post'))
    await click('结束并清除试读记录')
    assert.equal(
      await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pinix.study:')).length),
      0,
    )
    log('✓ 推荐阅读、世界地图、进度解锁此刻、原句到独立插图、接读后回到原段与停读处、公共关系探索')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(base + '/#/writing')
    await wait('随手记')
    requests.length = 0
    await click('新建作品')
    await label('书名').fill('灯下书')
    await click('开始写作')
    const area = label('章节正文')
    await area.fill('未选中的序言')
    await click('收起键盘')
    await click('章节')
    await click('新建章节')
    await label('章名').fill('灯下')
    await click('开始写作')
    const first = '叶舟把灯芯挑亮。\n“有人来过。”'
    await area.fill(first + '\n<!--私下记的一笔-->')
    await area.evaluate((el) => el.setSelectionRange(0, 2))
    await click('收起键盘')
    await click('设定')
    await click('新建')
    await label('作者私注').fill('最后一页的谜底')
    await page.locator('.entry-form summary').click()
    await label('外观').fill('穿一件褪色的蓝布短袄')
    await click('建卡')
    await click('关闭')
    await area.evaluate((el) => el.setSelectionRange(10, 10))
    await click('参考图')
    await label('选择私密参考图').setInputFiles({
      name: '灯下.webp',
      mimeType: 'image/webp',
      buffer: await readFile(new URL('../../public/winter.webp', import.meta.url)),
    })
    await click('放到这段后')
    await click('编辑配图')
    await label('插图图注').fill('第一盏灯')
    await page.locator('summary').filter({ hasText: '关联人物与地点' }).click()
    await page.getByRole('checkbox', { name: /叶舟/ }).check()
    await click('保存配图')
    await click('预览本章')
    const plate = page.locator('.layouts article figure')
    await plate.locator('img').evaluate((img) => img.decode())
    assert.equal(await plate.evaluate((e) => e.previousElementSibling.innerText.trim()), '“有人来过。”')
    await shot('phone-illustrated')
    await wait('已保存')
    await click('关闭')
    await click('更多')
    await click('选章发布')
    await wait(writer.name)
    await shot('phone-release')
    await page.locator('summary').filter({ hasText: '公开档案' }).click()
    await page.getByRole('checkbox', { name: /叶舟/ }).check()
    await label('叶舟的公开简介').fill('江边挑灯人。')
    await label('档案公开时间').click()
    await click('读完 · 灯下')
    await page.locator('summary').filter({ hasText: '摘录与标签' }).click()
    await label('标签').fill('IF线')
    await page.locator('summary').filter({ hasText: '标签公开时间' }).click()
    await label('IF的公开时间').click()
    await click('读完 · 灯下')
    await page.locator('summary').filter({ hasText: '人物、关系' }).click()
    await click('叶舟')
    await label('添加主题').fill('灯船')
    await click('确认添加主题')
    await page.locator('summary').filter({ hasText: '封面、插图' }).click()
    await page.getByRole('button', { name: /灯下 · 第 2 段后.*按原位置配图/ }).click()
    assert.equal(await label('公开图注').inputValue(), '第一盏灯')
    await label('素材署名').fill('江上画室')
    await click('预览公开版')
    await wait('公开预览')
    await page.locator('.chapter-sample summary').click()
    const preview = page.locator('.chapter-sample figure')
    assert.equal(await preview.count(), 0)
    await label('模拟阅读进度').click()
    await click('读完 · 灯下')
    await preview.locator('img').evaluate((img) => img.decode())
    assert.equal(await preview.evaluate((e) => e.previousElementSibling.innerText.trim()), '“有人来过。”')
    await shot('phone-proof')
    assert.equal(requests.length, 0)
    await page.route(
      '**/api/community/publish',
      async (route) => {
        const response = await route.fetch()
        assert.equal(response.ok(), true)
        await route.abort()
      },
      { times: 1 },
    )
    await click('确认发布')
    await page.getByRole('alert').first().waitFor()
    await click('确认发布')
    await wait('发布成功')
    const sent = requests.at(-1).postDataJSON()
    assert.doesNotMatch(
      JSON.stringify(sent),
      /未选中的序言|最后一页的谜底|私下记的一笔|作者私注|editorDocument|sourceKey|nodeId|revision|local-/u,
    )
    const [posted] = (await api(writer, 'published')).worlds
    assert.equal((await api(writer, 'published')).worlds.filter((w) => w.title === sent.title).length, 1)
    assert.equal(requests.filter((r) => r.url().endsWith('/images')).length, 1)
    await api(writer, 'publish', { ...sent, title: '同一回执的另一份内容' }, 409)
    const published = await api(null, 'read/' + posted.id)
    assert.equal(published.chapters.length, 1)
    assert.deepEqual(published.tags, [])
    assert.equal(published.media.length, 0)
    assert.deepEqual(
      published.entities.map((e) => e.name),
      ['灯船'],
    )
    await api(owner, 'progress', { id: posted.id, version: posted.version, chapter: sent.chapters[0].id })
    const unlocked = await api(owner, 'read/' + posted.id)
    assert.equal(unlocked.media[0].caption, '第一盏灯')
    assert.equal(unlocked.media[0].after, 1)
    assert.equal(published.credit, '江上画室')
    assert.deepEqual(
      unlocked.entities.map((e) => e.name),
      ['叶舟', '灯船'],
    )
    assert.equal(published.paragraphs.join('\n'), first)
    await click('继续写作')
    const revision = '**叶舟吹熄了灯。**\n“留在原地。”\n“有人来过。”'
    await area.fill(revision)
    await click('更多')
    await click('选章发布')
    await wait('修订发布')
    await click('预览公开版')
    await wait('修订 · 灯下')
    assert.equal((await api(null, 'read/' + posted.id)).paragraphs.join('\n'), first)
    await click('确认发布新版')
    await wait('发布成功')
    assert.deepEqual(requests.at(-1).postDataJSON().tagAt, sent.tagAt)
    assert.equal((await api(null, 'read/' + posted.id)).paragraphs.join('\n'), revision)
    assert.equal(
      (await api(null, 'read/' + posted.id + '?version=' + posted.version)).paragraphs.join('\n'),
      first,
    )
    await click('继续写作')
    await area.waitFor()
    assert.equal(await area.inputValue(), revision)
    assert.equal((await api(writer, 'read/' + posted.id)).media[0].after, 2)
    await checkSketch({ page, click, wait, label, requests, area, shot, api, owner, writer })
    await page.goto(base + '/#/read/' + posted.id)
    await page.locator('.prose .entity-mention.md-strong').first().waitFor()
    assert.equal((await page.locator('.prose').first().innerText()).trim(), '叶舟吹熄了灯。')
    log('✓ 手机私稿按章发布、选图选人、确认前零上传、私有字段排除与两版独立回读')
    await verifyCircleThread({ page, base, api, owner, writer, click, label, shot })
    await page.goto(base + '/#/')
    requests.length = 0
    await page.locator('.tonight').click()
    await label('故事要求').fill('一张邮票从门缝里滑进来。')
    const calls = () => requests.filter(r => r.url().endsWith('/trial'))
    assert.equal(calls().length, 0)
    await click('生成短篇')
    await wait('第七封信')
    assert.equal(calls().length, 1)
    const payload = calls()[0].postDataJSON()
    assert.equal(payload.kind, 'story')
    assert.deepEqual(Object.keys(payload).sort(), ['instruction', 'kind', 'mode', 'model', 'modelId', 'panelId'])
    await click('存到本机书架')
    await page.getByText('打开已存的短篇').click()
    await page.locator('.device-reader').waitFor()
    await page.reload()
    await page.getByText('“这次，你先看。”').first().waitFor()
    const text = await page.locator('.device-reader').innerText()
    const lines = await page.locator('.device-reader .story p.prose').allTextContents()
    assert.equal(lines[0], '第七封信')
    assert.match(lines[1], /AI 创作/u)
    assert.deepEqual(lines.slice(2), ['一张邮票从门缝里滑进来。', '“这次，你先看。”'])
    assert.doesNotMatch(text, /短标题|正文：|\*\*/u)
    assert(!(await api(writer, 'home')).feed.some(w => w.title === '第七封信'))
    log('✓ 定制短篇仅确认后调用，去除模型标题标签，存入本机书架后可重开且社区无发布')
  } catch (e) {
    await shot('release-issue')
    log(
      await page
        .locator('body')
        .innerText()
        .then((t) => t.slice(0, 360)),
    )
    throw e
  } finally {
    await browser.close()
  }
}

async function verifyCircleThread({ page, base, api, owner, writer, click, label, shot }) {
  const title = '邮戳为什么迟了一天？'
  const answer = '跨过日界线，日期就要改。'
  const open = (path) => page.goto(base + '/#/' + path)
  const visit = async (name) => {
    await open('fandom/' + name)
    await page.locator('.world-nav').getByText('讨论', { exact: true }).click()
    const article = page.locator('.topics article').filter({ hasText: title })
    await article.waitFor()
    assert.equal(await article.count(), 1)
    assert.match(await article.innerText(), /米花町的猫头鹰不送死信/u)
    return article
  }
  await open('world/beika-owl')
  await page.locator('.world-nav').getByText('讨论', { exact: true }).click()
  await click('写讨论')
  await label('正文').fill(title + '寄件人在伦敦，收件人在东京。')
  await click('发布')
  await page.getByRole('heading', { name: title, exact: true }).waitFor()
  const publication = page.waitForResponse((r) => r.url().endsWith('/publish') && r.ok())
  await click('确认发布')
  const { id, version } = await (await publication).json()
  await page.waitForURL('**/#/read/' + id)
  const first = await visit('哈利·波特')
  const link = await first.locator('.subject').getAttribute('href')
  await first.getByLabel('查看回复').click()
  await page.getByPlaceholder('写下你的想法…').fill(answer)
  await click('发送')
  await page.getByText(answer, { exact: true }).waitFor()
  await click('关闭')
  await page.getByText(answer, { exact: true }).waitFor({ state: 'hidden' })
  const followUp = '伦敦盖的戳，还是东京盖的？'
  const post = await api(writer, 'read/' + id + '?version=' + version)
  await api(owner, 'comments', {
    id,
    version,
    chapter: post.chapter,
    paragraph: null,
    reply: post.comments.find((c) => c.text === answer).id,
    text: followUp,
    quote: false,
    spoilerAt: '',
  })
  const other = await visit('名侦探柯南')
  assert.equal(await other.locator('.subject').getAttribute('href'), link)
  await other.getByLabel('查看回复').click()
  await page.getByText(answer, { exact: true }).waitFor()
  await page.locator('.thread .focused').filter({ hasText: followUp }).waitFor()
  await shot('circle-replies')
  await click('只看楼主')
  await page.getByText(followUp, { exact: true }).waitFor({ state: 'hidden' })
  await page.getByText(answer, { exact: true }).waitFor()
  await click('看全部')
  await page.getByText(followUp, { exact: true }).waitFor()
  await click('关闭')
  await api(owner, 'topics/withdraw', { id, version }, 403)
  await api(writer, 'topics/withdraw', { id, version: 'prior' }, 409)
  await other.getByLabel('更多讨论操作').click()
  await click('撤回讨论')
  await click('确认撤回')
  await other.waitFor({ state: 'hidden' })
  await api(owner, 'read/' + id + '?version=' + version, undefined, 404)
  assert(!(await api(writer, 'home')).feed.some((w) => w.id === id))
  for (const name of ['哈利·波特', '名侦探柯南']) {
    await open('fandom/' + name)
    await page.locator('.world-heading h1').filter({ hasText: name }).waitFor()
    const tab = page.locator('.world-nav').getByText('讨论', { exact: true })
    if (await tab.count()) await tab.click()
    assert.equal(await page.getByText(title, { exact: true }).count(), 0)
  }
  log('✓ 留空标题取首句，两圈同帖与原位回复，拒绝越权和过期撤回，撤回后正文和回复同时不可读')
}

async function checkSketch({ page, click, wait, label, requests, area, shot, api, owner, writer }) {
  requests.length = 0
  const scene = '拱顶下的煤气灯亮了。叶舟把灯芯挑亮，玻璃上蒙着一层霜。'
  const privacy = '不在选段里的旧码头'
  const chapter = privacy + '\n' + scene + '\n这时他才想起那张船票。'
  await area.fill(chapter)
  const offset = privacy.length + 3
  await area.evaluate((el, start) => el.setSelectionRange(start, start), offset)
  await click('收起键盘')
  await wait('已保存')
  await click('参考图')
  await click('画这一场')
  await page.locator('.sketch summary').filter({ hasText: '外观' }).click()
  await click('叶舟')
  await label('本次要求').fill('从桥头看早市')
  assert.deepEqual(await area.evaluate((el) => [el.selectionStart, el.selectionEnd]), [offset, offset])
  assert.match(await label('发送的外观与场景').inputValue(), /蓝布短袄/u)
  await shot('phone-scene')
  assert.equal(requests.length, 0)
  const send = async (action) => {
    await page.getByRole('button', { name: new RegExp('确认' + action) }).click()
    await page.locator('.sketch .discard').waitFor()
    const req = requests
      .filter((r) => r.url().endsWith('/visual'))
      .at(-1)
      .postDataJSON()
    assert.equal(req.text, scene)
    assert.doesNotMatch(JSON.stringify(req), /旧码头|那张船票|私注|谜底|editorDocument|sourceKey|chapterId/u)
    return req
  }
  await page.route(
    '**/api/community/visual',
    async (route) => {
      const response = await route.fetch()
      assert(response.ok())
      await route.abort()
    },
    { times: 1 },
  )
  const draw = await send('试画')
  assert.equal(requests.filter((r) => r.url().endsWith('/visual')).length, 1)
  assert.match(draw.appearance, /蓝布短袄/u)
  assert(!draw.reference)
  const record = await api(writer, 'visual/scene/' + draw.scene)
  assert.equal(record.jobs[0].state, 'ready')
  assert.equal((await api(owner, 'visual/scene/' + draw.scene)).jobs.length, 0)
  await api(owner, 'visual/' + draw.id + '/image', undefined, 404)
  await api(writer, 'visual/' + draw.id + '/adopt', {}, 404)
  assert(!JSON.stringify(record).includes('玻璃上'))
  await click('采用到段后')
  const figure = page.locator('.layouts article figure').first()
  await figure.locator('img').evaluate((img) => img.decode())
  assert.equal(await figure.evaluate((el) => el.previousElementSibling.innerText.trim()), scene)
  assert.equal((await api(writer, 'visual/scene/' + draw.scene)).jobs.length, 0)
  await figure.getByRole('button', { name: '对照原文' }).click()
  await page.getByAltText('将发送的参考画面').evaluate((e) => e.decode())
  const compare = await send('对照')
  assert(compare.reference.preview && !compare.reference.id)
  assert.equal(await area.inputValue(), chapter)
  await click('上一级')
  await figure.getByRole('button', { name: '看图试写' }).click()
  await send('试写')
  const candidate = await page.locator('.sketch .answer').innerText()
  await shot('phone-scene-trial')
  assert.equal(await area.inputValue(), chapter)
  await click('替换选段')
  await page.locator('.sketch').waitFor({ state: 'hidden' })
  await wait('已保存')
  assert.equal(await area.inputValue(), chapter.replace(scene, candidate))
  await click('撤销')
  await page.waitForFunction(
    (value) => document.querySelector('[aria-label="章节正文"]').value === value,
    chapter,
  )
  await wait('已保存')
  assert.equal(await area.inputValue(), chapter)
  assert(!requests.some((r) => /\/(images|drafts|publish)$/.test(r.url())))
  log('✓ 私稿选段试画、跨账号隔离、手动放图、图文对照、确认替换与单步撤销')
}
