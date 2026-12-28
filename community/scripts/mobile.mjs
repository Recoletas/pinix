import { chromium } from 'playwright'
import { verifyReadingWorld } from './readingWorld.mjs'
import { verifyOfflineReading, verifyReadingStudy } from './offlineReading.mjs'
import { verifyOfflineWriting, verifyPrivateWorld } from './offlineWriting.mjs'
import assert from 'node:assert/strict'
import { log, error } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export async function checkMobile({ base, owner, writer, api }) {
  const browser = await chromium.launch()
  const { PINIX_SCREENSHOTS: directory } = process.env
  const mobile = { width: 390, height: 844 }
  const context = await browser.newContext({
    viewport: mobile,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const errors = []
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = async (name) => button(name).click()
  const visit = async (path) => page.goto(base + '/#/' + path)
  const prose = page.locator('p.prose')
  const checkPlate = async () => {
    const figure = page.locator('p.prose + figure').first()
    await figure.locator('img').evaluate((img) => img.decode())
    assert.equal(await figure.getByText('早市，钟响之前', { exact: true }).count(), 1)
  }
  const finish = async () => {
    const progress = page.waitForResponse((r) => r.url().endsWith('/progress') && r.status() === 200)
    await page.locator('.reader .end').scrollIntoViewIfNeeded()
    await progress
  }
  const capture = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow on ' + name,
    )
    if (directory) {
      await page.locator('.van-toast').first().waitFor({ state: 'hidden' })
      await page.evaluate(() =>
        Promise.all(
          Array.from(document.images)
            .filter((i) => i.getBoundingClientRect().top < innerHeight)
            .map((i) => i.decode()),
        ),
      )
      await mkdir(directory, { recursive: true })
      await page.screenshot({ path: join(directory, name + '.png'), animations: 'disabled' })
    }
  }
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  try {
    await visit('')
    await page.locator('.feature-main').first().waitFor()
    await capture('feed')
    await page.setViewportSize({ width: 320, height: 640 })
    await capture('compact')
    await page.setViewportSize(mobile)
    await page.getByRole('link', { name: '书架', exact: true }).click()
    await click('书架选项')
    await click('登录')
    await page.locator('[type="email"]').waitFor()
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 320, height: 812 })
    await visit('world/classic-valley')
    await click('展开地图')
    await button('展开武陵溪').waitFor()
    await button('武陵溪').tap()
    assert.equal(await button('山口').count(), 0)
    await page.setViewportSize(mobile)
    await visit('read/winter/bells')
    await prose.nth(1).waitFor()
    await prose.nth(1).dispatchEvent('contextmenu')
    await click('从这里创作')
    await click('自己写')
    await page.locator('[type="email"]').fill(owner.email)
    await page.locator('[type="password"]').fill(owner.password)
    await page.locator('form').getByRole('button', { name: '登录', exact: true }).click()
    await page.waitForURL('**/#/write')
    await page.locator('.manuscript .origin').waitFor()
    assert((await page.locator('.manuscript .origin').innerText()).includes('母亲'))
    await visit('read/winter/bells')
    await prose.nth(2).waitFor()
    await checkPlate()
    const pairWidth = await prose.nth(2).evaluate(async (paragraph) => {
      await document.fonts.ready
      const text = [...paragraph.childNodes].find((node) => node.data?.includes('。”'))
      const i = text.data.lastIndexOf('。”')
      const range = document.createRange()
      range.setStart(text, i)
      range.setEnd(text, i + 2)
      return range.getBoundingClientRect().width / parseFloat(getComputedStyle(paragraph).fontSize)
    })
    assert(pairWidth > 1.3 && pairWidth < 1.7, 'Closing punctuation should share half a cell')
    await capture('read')
    await finish()
    await visit('world/winter?tab=档案')
    await click('展开地图')
    const pin = page.locator('.atlas-pin').filter({ hasText: '玻璃市场' })
    await pin.waitFor()
    assert(!(await page.locator('main').innerText()).includes('温斯顿'))
    await pin.scrollIntoViewIfNeeded()
    await capture('world')
    const mapUrl = page.url()
    await pin.click()
    await click('展开玻璃市场')
    assert.equal(page.url(), mapUrl)
    await page
      .getByText(/生铁支架上的玻璃拱顶/)
      .first()
      .waitFor()
    await page.locator('article.folder a.passage').first().click()
    await prose.nth(5).waitFor()
    assert.match(page.url(), /p=5/u)
    await page.locator('p.prose:focus').waitFor()
    assert(
      await prose
        .nth(5)
        .evaluate((p) => p === document.activeElement && getComputedStyle(p).outlineStyle === 'none'),
    )
    await checkPlate()
    await capture('map-passage')
    await visit('read/winter/bells')
    const picked = await prose.nth(2).evaluate((element) => {
      const text = [...element.childNodes].find((n) => n.data?.includes('。”'))
      const selection = window.getSelection()
      selection.setBaseAndExtent(text, 0, text, 4)
      return text.data.slice(0, 4)
    })
    await page.getByRole('button', { name: '段落操作' }).waitFor()
    assert.equal(await page.evaluate(() => window.getSelection().toString()), picked)
    await click('段落操作')
    await click('写段评')
    await page.getByLabel('引用原句').check()
    const note = '如果这只钟的主人还在等呢？'
    await page.getByPlaceholder('写下你的想法…').fill(note)
    await click('发送')
    await page.getByText(note, { exact: true }).waitFor()
    await capture('comments')
    await page.keyboard.press('Escape')
    await page.locator('.bubble').first().waitFor()
    await prose.first().dispatchEvent('contextmenu')
    await click('从这里创作')
    assert.equal(await page.locator('.sheet .actions button').count(), 5)
    await click('自己写')
    const name = '凌晨四点的船'
    const text = '河上没有雾。\n我第一次看见对岸。'
    const input = page.getByLabel('正文', { exact: true })
    await page.getByLabel('作品标题').fill(name)
    await input.fill(text)
    await button('已保存').waitFor()
    await capture('draft')
    await page.waitForURL(/#\/write\?draft=/)
    await input.evaluate((el) => el.setSelectionRange(2, 4))
    await page.reload()
    await button('已保存').waitFor()
    assert.equal(await input.inputValue(), text)
    assert.deepEqual(await input.evaluate((el) => [el.selectionStart, el.selectionEnd]), [2, 4])
    await visit('writing')
    await page.reload()
    await click('写作选项')
    await click('社区投稿与草稿')
    await page.getByRole('button', { name: new RegExp(name) }).click()
    assert.equal(await input.inputValue(), text)
    await input.evaluate((el) => el.setSelectionRange(el.value.indexOf('\n') + 1, el.value.length))
    await click('助手')
    await click('改写与续写')
    await click('生成私人试读稿')
    await button('采用到草稿').waitFor()
    assert.equal(await input.inputValue(), text)
    await page.keyboard.press('Escape')
    await button('已保存').waitFor()
    await visit('shelf?tab=草稿')
    await page.reload()
    await page.getByRole('button', { name: new RegExp(name) }).click()
    await page.getByRole('button', { name: /私人试读稿/ }).click()
    assert.equal(await input.inputValue(), text)
    await click('采用到草稿')
    assert.equal(await input.inputValue(), '河上没有雾。\n窗外，钟声迟了一拍。')
    const interrupted = '河上没有雾。\n\n船开了。'
    await input.fill(interrupted)
    await input.evaluate((el) => {
      const pos = el.value.indexOf('\n') + 1
      el.setSelectionRange(pos, pos)
    })
    await click('助手')
    await click('改写与续写')
    await page.getByPlaceholder('仅本次请求使用').fill('fixture-private')
    await click('生成私人试读稿')
    await button('采用到草稿').waitFor()
    assert(await button('再试一次').isDisabled())
    await page.keyboard.press('Escape')
    await button('已保存').waitFor()
    await page.reload()
    await page.getByRole('button', { name: /私人试读稿/ }).click()
    await click('采用到草稿')
    assert.equal(await input.inputValue(), '河上没有雾。\n窗外，钟声迟了一拍。\n船开了。')
    await click('发布')
    assert.equal(await page.getByLabel('创作方式').inputValue(), 'assisted')
    await click('确认发布')
    await page.locator('.reader h1').filter({ hasText: name }).waitFor()
    const fresh = await api(owner, 'home')
    assert(fresh.feed.find((w) => w.title === name)?.parent?.chapter === 'bells')
    assert(!fresh.drafts.some((d) => d.title === name))
    assert(!(await api(null, 'home')).feed.some((w) => w.title === name))
    await visit('write')
    const worldTitle = '冬夜末班渡轮'
    await page.getByLabel('作品标题').fill(worldTitle)
    await input.fill('抬起栏杆。\n河面上只有一粒灯火。')
    await input.evaluate((el) => el.setSelectionRange(0, 0))
    const keyboard = await context.newCDPSession(page)
    await keyboard.send('Input.imeSetComposition', { text: 'men wei', selectionStart: 7, selectionEnd: 7 })
    await keyboard.send('Input.insertText', { text: '门卫' })
    await keyboard.detach()
    await input.evaluate((el) => el.setSelectionRange(0, 2))
    await click('成对引号')
    assert.equal(await input.inputValue(), '“门卫”抬起栏杆。\n河面上只有一粒灯火。')
    await click('撤销')
    assert.equal(await input.inputValue(), '门卫抬起栏杆。\n河面上只有一粒灯火。')
    await click('配图')
    const mapImage = fileURLToPath(new URL('../../public/winter-map.webp', import.meta.url))
    await page
      .locator('.row')
      .filter({ hasText: '公开地图底图' })
      .locator('[type=file]')
      .setInputFiles(mapImage)
    await page.getByLabel('地图公开时间').selectOption({ index: 1 })
    await click('完成')
    await click('档案')
    await click('添加公开档案')
    await page.getByPlaceholder('名称', { exact: true }).fill('旧渡口')
    await page.getByLabel('类型', { exact: true }).selectOption('place')
    await page.getByPlaceholder('初次登场时可以公开的介绍').fill('北岸仅存的木码头。')
    await page.locator('.pin-picker img').evaluate((el) => el.decode())
    await click('在地图上标记地点')
    await click('存入草稿')
    await page.keyboard.press('Escape')
    await click('发布')
    await click('确认发布')
    await page.waitForURL('**/#/world/*')
    await click('档案')
    await click('展开地图')
    await page.locator('.atlas-pin').filter({ hasText: '旧渡口' }).click()
    await page
      .getByText(/北岸仅存的木码头/)
      .first()
      .waitFor()
    const visitor = await api(null, 'home')
    const current = visitor.feed.find((w) => w.title === worldTitle)
    const archive = visitor.worlds[current.id]
    assert.equal(archive.map, '')
    assert.equal(archive.objects[0].name, '旧渡口')
    assert(!('x' in archive.objects[0] || 'y' in archive.objects[0]))
    const ownerPin = (await api(owner, 'home')).worlds[current.id].objects[0]
    assert(Math.abs(ownerPin.x - 50) < 1 && Math.abs(ownerPin.y - 50) < 1)
    log(
      '✓ author map upload, tap to place, published marker, unrevealed map and coordinates withheld from new readers',
    )
    // The same anchored scene must survive a sheet closing, a re-open and an edit to its original line.
    await visit('read/winter/bells')
    await prose.nth(5).dispatchEvent('contextmenu')
    await click('从这里创作')
    await click('自己写')
    await page.getByLabel('作品标题').fill('雾中的北桥')
    await input.fill('老人敲了敲铁锅。\n一声钟响传来。')
    await click('配图')
    await click('试画')
    await click('添加参考图')
    await page.locator('.attachment .strip button').first().click()
    await capture('art-direction')
    await click('试画一张')
    await click('放大候选')
    const candidate = page.locator('.van-image-preview')
    await candidate.waitFor()
    await page.evaluate(() => window.dispatchEvent(new Event('pinax:mobile-back', { cancelable: true })))
    await candidate.waitFor({ state: 'hidden' })
    await button('放大候选').waitFor()
    await page.keyboard.press('Escape')
    await input.fill('老人敲了敲铁锅。\n雪落下来。')
    await button('已保存').waitFor()
    await page.reload()
    await page.getByRole('button', { name: /私人候选/ }).click()
    await button('放大候选').waitFor()
    assert(await button('放入草稿').isDisabled())
    await click('选位置')
    await page.locator('.nearby button').first().click()
    await click('放入第 1 段后')
    await page.getByPlaceholder('图注').fill('响钟之前')
    await page.locator('.picture').getByRole('button', { name: '对照原文' }).click()
    await page.locator('.sheet .action').click()
    await page.locator('article.note small').waitFor()
    await page.keyboard.press('Escape')
    await input.evaluate((el) => el.setSelectionRange(0, el.value.indexOf('\n')))
    await click('助手')
    await click('改写与续写')
    await click('添加参考图')
    const reference = page.locator('.attachment .strip button').first()
    await reference.click()
    assert(await button('生成私人试读稿').isEnabled())
    await click('移除参考图')
    assert(await button('生成私人试读稿').isDisabled(), 'text quota is independent from vision')
    await click('添加参考图')
    await reference.click()
    const povSelect = page.getByLabel('视角人物')
    assert(!(await povSelect.innerText()).includes('温斯顿'))
    await povSelect.selectOption('chestnut')
    await click('生成私人试读稿')
    await button('采用到草稿').waitFor()
    assert.equal(await input.inputValue(), '老人敲了敲铁锅。\n雪落下来。')
    await page.keyboard.press('Escape')
    await button('改写与续写').waitFor()
    await click('关闭')
    await click('发布')
    await click('确认发布')
    await page.locator('main.reader figure img').waitFor()
    const published = await api(owner, 'read/' + new URL(page.url()).hash.split('/')[2].split('?')[0])
    assert.deepEqual(
      published.media.map((img) => [img.after, img.caption]),
      [[0, '响钟之前']],
    )
    assert(!JSON.stringify(published).includes('vision-fixture'))
    log(
      '✓ reference permission, moving and adopting a private drawing, comparison, independent vision and text',
    )
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.setViewportSize({ width: 844, height: 390 })
    await capture('landscape')
    await page.setViewportSize(mobile)
    await visit('read/winter/bells')
    await prose.nth(1).waitFor()
    await capture('night')
    log(
      '✓ production UI: sign-in, chapter progress, spoiler-safe map, paragraph bubble, fork, draft, private rewrite and publication',
    )
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
      await page.reload()
      await prose.nth(1).waitFor()
    }
    assert(await page.evaluate(() => !!navigator.serviceWorker.controller))
    const cached = await page.evaluate(async () => {
      const entries = await Promise.all(
        (await caches.keys()).map(async (name) =>
          (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname),
        ),
      )
      return entries.flat()
    })
    assert(cached.includes('/index.html') && !cached.some((p) => p.startsWith('/api/')))
    const endpoint = base + '/api/community/'
    const credentials = await context.cookies(endpoint + 'home')
    assert(credentials.some((c) => c.httpOnly && c.sameSite === 'Strict' && c.expires > Date.now() / 1000))
    assert.equal(
      await page.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith('pinix.session:'))),
      false,
    )
    const other = await context.newPage()
    other.setDefaultTimeout(7000)
    await other.goto(base + '/#/shelf')
    await other.getByRole('button', { name: '书架选项', exact: true }).click()
    await other.getByRole('button', { name: owner.name, exact: true }).waitFor()
    await other.keyboard.press('Escape')
    await other.goto(base + '/#/write')
    const editor = other.getByLabel('作品标题')
    await editor.waitFor()
    const switched = await context.request.post(endpoint + 'login', {
      headers: { 'X-Pinix-Browser': 'guest' },
      data: { email: writer.email, password: writer.password },
    })
    assert.deepEqual(await switched.json(), { ok: true })
    const rejected = other.waitForResponse((r) => r.url().endsWith('/drafts') && r.status() === 401)
    await editor.fill('旧窗口未保存的手稿')
    await rejected
    const next = await api(writer, 'home')
    assert(!next.drafts.some((d) => d.title === '旧窗口未保存的手稿'))
    await other.close()
    const logout = await context.request.post(endpoint + 'logout', {
      headers: { 'X-Pinix-Browser': next.self.id },
      data: {},
    })
    assert.equal(logout.status(), 200)
    assert(!(await context.cookies(endpoint + 'home')).some((c) => c.name.endsWith('session_token')))
    log('✓ browser session survives reopening, stale-tab autosave isolated, logout clears cookie')
    await verifyImageProgress(browser, base, api, owner)
    await verifyFandom(browser, base, api, writer)
    await context.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await click('离线试读')
    await page.locator('.feature-main').first().waitFor()
    await visit('read/winter/bells')
    await prose.first().waitFor()
    await checkPlate()
    assert(!(await page.locator('body').innerText()).includes(note))
    assert.equal(await page.locator('.bubble').count(), 0)
    assert.equal(await page.evaluate((t) => JSON.stringify(localStorage).includes(t), name), false)
    await capture('offline')
    await visit('read/dawn')
    await page
      .locator('figure img')
      .first()
      .evaluate((img) => img.decode())
    await page.getByText('取材自《铅青时分》', { exact: false }).click()
    await page.locator('p.prose').first().waitFor()
    assert.match(page.url(), /#\/read\/winter/)
    assert.deepEqual(errors, [])
    log('✓ 320/390/landscape, dark mode, offline cold reload, sample isolation, public-only asset cache')
    await verifyOfflineWriting({ browser, page, base, capture })
    await verifyOfflineReading({ page, base, capture })
    await verifyReadingStudy({ browser, base })
    await verifyReadingWorld({ browser, base })
    log('✓ 导书、双协议探针、原句回读、手动合并、跨章可见名册与保存连接重开')
    await verifyPrivateWorld({ browser, page, base, capture })
    log('✓ 离线长篇导入、冷启动、跳读回位、同文件去重与私人速记回读')
    assert.deepEqual(errors, [])
    log('✓ 离线速记、章节与设定、造型图、见闻、跨设备恢复、光标试写与单步撤销、配图提问和重开追问')
  } catch (e) {
    error(
      errors,
      await page
        .locator('body')
        .innerText({ timeout: 1000 })
        .then((t) => t.slice(0, 400))
        .catch(() => ''),
    )
    throw e
  } finally {
    await browser.close()
  }
}
// A missing image must not complete a picture-only chapter or create a spoiler unlock.
async function verifyImageProgress(browser, base, api, owner) {
  const file = await readFile(new URL('../../public/pinax-icon-192.png', import.meta.url))
  const image = await api(owner, 'images', new Blob([file], { type: 'image/png' }))
  const art = await api(owner, 'publish', {
    kind: 'illustration',
    world: 'winter',
    title: '桥上的钟',
    ai: 'human',
    policy: { fork: true, ai: true, export: true, tavern: true },
    chapters: [{ id: 'art', title: '钟声', body: '' }],
    images: [{ id: image.id, caption: '河面' }],
  })
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(6500)
  await page.addInitScript(() => localStorage.setItem('pinix.reading', JSON.stringify({ pure: true })))
  let requests = 0,
    finishes = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/progress')) finishes++
  })
  let release
  const hold = new Promise((resolve) => {
    release = resolve
  })
  await page.route('**/api/community/files/**', async (route) => {
    if (++requests === 1) return route.abort()
    await hold
    return route.continue()
  })
  await page.goto(base + '/#/read/' + art.id)
  const show = page.getByText('仅查看本页图片')
  await show.waitFor()
  await page.waitForTimeout(700)
  assert.equal(requests, 0)
  await show.click()
  await page.locator('.retry').click()
  await page.waitForTimeout(800)
  assert.equal(finishes, 0)
  const done = page.waitForResponse((r) => r.url().endsWith('/progress') && r.ok())
  release()
  await done
  assert.equal(finishes, 1)
  await page.close()
  log('✓ no pure-mode downloads and no chapter progress until the failed picture loads on retry')
}

async function verifyFandom(browser, base, api, writer) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
    locale: 'zh-CN',
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  })
  context.setDefaultTimeout(7000)
  const login = await context.request.post(base + '/api/community/login', {
    headers: { 'X-Pinix-Browser': 'guest' },
    data: { email: writer.email, password: writer.password },
  })
  assert.equal(login.status(), 200)
  const page = await context.newPage()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const go = (path) => page.goto(base + '/#/' + path)
  const characterSearch = 'search?q=' + encodeURIComponent('赫敏')
  await go(characterSearch)
  await page.getByText('没有匹配的作品', { exact: true }).waitFor()
  await page.getByRole('searchbox').fill('江户川柯南')
  await page.getByText('米花町的猫头鹰不送死信', { exact: true }).waitFor()
  await go('?tab=同人&format=图画')
  const picture = page.locator('article.art').filter({ hasText: '三个纳特' })
  await picture.locator('img').evaluate((img) => img.decode())
  await picture.locator('.feature-main').click()
  await page
    .locator('figure img')
    .first()
    .evaluate((img) => img.decode())
  await page.locator('.heading .source').click()
  await page.locator('p.prose').first().waitFor()
  assert.match(page.url(), /#\/read\/hogsmeade-mending/)
  await go('worlds?tab=同人圈')
  const directory = page.getByLabel('查找同人圈')
  await directory.fill('SPY×FAMILY')
  await page.getByText('去「SPY×FAMILY」写同人', { exact: true }).waitFor()
  await directory.fill('HP × 柯南')
  await page.locator('.circle-row').click()
  await page.locator('.opening .feature-main').waitFor()
  assert.equal(await page.locator('.opening .feature-main, .feature').count(), 1)
  await page.locator('.world-heading').getByRole('button', { name: '更多' }).click()
  await button('写联动').waitFor()
  await button('关闭').click()
  await go('worlds?tab=同人圈')
  await directory.fill('HARRY POTTER')
  await page.locator('.circle-row').filter({ hasText: '哈利·波特' }).click()
  await page.locator('.world-heading').getByRole('button', { name: '更多' }).click()
  await button('关注').click()
  await button('已关注').waitFor()
  await button('关闭').click()
  await button('搜索').click()
  await button('联动').click()
  await button('查看作品').click()
  await page.getByText('米花町的猫头鹰不送死信', { exact: true }).click()
  await page.locator('p.prose').first().waitFor()
  assert.equal(await page.locator('.heading .circles a').count(), 2)
  await page.locator('.heading .circles a').first().click()
  await page.locator('.world-heading').getByRole('button', { name: '更多' }).click()
  await button('写同人').click()
  const title = '站台外的雪'
  const input = page.getByLabel('正文', { exact: true })
  await page.getByLabel('作品标题').fill(title)
  await input.fill('晚班车到了。')
  await page.locator('.toolbar button.title').click()
  await page.locator('.circle-picker>.row').click()
  await page.getByLabel('搜索或填写 IP').fill('Detective Conan')
  await button('名侦探柯南').click()
  await page.keyboard.press('Escape')
  await button('已保存').waitFor()
  const url = page.url()
  const body = Array.from(
    { length: 45 },
    (_, i) => '第' + (i + 1) + '节车厢。一只白猫头鹰正贴着铁轨，迎着晚班火车飞来。',
  ).join('\n')
  await context.setOffline(true)
  await input.fill(body)
  await page.getByText(/本地已存/).waitFor()
  await page.close()
  await context.setOffline(false)
  const reopened = await context.newPage()
  await reopened.goto(url)
  await reopened.getByRole('button', { name: '已保存' }).waitFor()
  assert.equal(await reopened.getByLabel('正文', { exact: true }).inputValue(), body)
  await reopened.getByRole('button', { name: '发布', exact: true }).click()
  await reopened.getByRole('button', { name: '确认发布' }).click()
  await reopened.locator('.reader h1').waitFor()
  const { feed } = await api(writer, 'home')
  const work = feed.find((w) => w.title === title)
  assert.deepEqual(work.fandoms, ['哈利·波特', '名侦探柯南'])
  const cookies = await context.cookies()
  await context.close()
  const owl = feed.find((w) => w.id === 'beika-owl')
  await api(writer, 'progress', { id: owl.id, version: owl.version, chapter: owl.chapters[0].id })
  await api(writer, 'position', {
    id: work.id,
    version: work.version,
    chapter: work.chapters[0].id,
    paragraph: 21,
    ratio: 0.53,
  })
  const fresh = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    storageState: { cookies, origins: [] },
  })
  const device = await fresh.newPage()
  device.setDefaultTimeout(7000)
  await device.goto(base + '/#/' + characterSearch)
  await device.getByText(owl.title, { exact: true }).waitFor()
  await device.goto(base + '/#/?tab=关注')
  await device.locator('.feature').filter({ hasText: owl.title }).first().waitFor()
  assert.equal(await device.locator('.feature').filter({ hasText: owl.title }).count(), 1)
  await device.goto(base + '/#/shelf')
  const shelf = device.locator('.shelf-item').filter({ hasText: title })
  await device.getByRole('link', { name: '浏览记录' }).click()
  await shelf.waitFor()
  assert.match(await shelf.innerText(), /53%/)
  await device.locator('.shelf-tabs a').first().click()
  assert.equal(await shelf.count(), 0)
  await device.getByRole('link', { name: '浏览记录' }).click()
  await shelf.getByRole('button', { name: /加入书架/ }).click()
  await shelf.getByRole('button', { name: /移出书架/ }).waitFor()
  await device.locator('.shelf-tabs a').first().click()
  await shelf.locator('.book').click()
  await device.waitForFunction(() => window.scrollY > 300)
  const line = await device.locator('p.prose').nth(21).boundingBox()
  assert(line.y >= 45 && line.y < 90)
  await device.goto(base + '/#/shelf')
  await shelf.waitFor()
  assert.equal((await api(writer, 'home')).positions[work.id].ratio, 0.53)
  await shelf.click()
  await device.waitForFunction(() => window.scrollY > 300)
  const synced = device.waitForResponse((r) => r.url().endsWith('/position') && r.ok())
  await device
    .locator('p.prose')
    .nth(30)
    .evaluate((p) => p.scrollIntoView({ block: 'start' }))
  await synced
  await device.goto(base + '/#/shelf')
  await shelf.waitFor()
  await api(writer, 'preferences', { eraseHistory: true })
  await device.reload()
  await shelf.waitFor()
  await device.getByRole('link', { name: '浏览记录' }).click()
  await device.getByText('还没有浏览记录').waitFor()
  assert.equal(await device.locator('.shelf-item').count(), 0)
  assert.deepEqual((await api(writer, 'home')).positions, {})
  await device.locator('.shelf-tabs a').first().click()
  await shelf.locator('.book').click()
  await device.locator('p.prose').first().waitFor()
  await device.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  assert.equal(await device.evaluate(() => scrollY), 0)
  await device.goto(base + '/#/' + characterSearch)
  await device.getByText('没有匹配的作品', { exact: true }).waitFor()
  await device.goto(base+'/#/worlds')
  await device.locator('.world-picker').waitFor()
  assert.doesNotMatch(await device.locator('.moments').innerText(), /赫敏|回到原句/)
  await fresh.close()
  log('✓ 未读、读后与清空进度的角色搜索，同人圈联动、断网改稿后关页恢复与跨设备续读')
}
