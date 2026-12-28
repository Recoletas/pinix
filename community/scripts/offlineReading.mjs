import assert from 'node:assert/strict'

// Use the cached app and the system file entry. No seeded reading database.
export async function verifyOfflineReading({ page, base, capture }) {
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const source =
    '题记\r\n\r\n' +
    Array.from(
      { length: 615 },
      (_, i) =>
        '第' +
        (i + 1) +
        '章　旧渡口\r\n' +
        (i === 0 ? '沈砚站在北桥等林晚。\r\n' : '') +
        (i === 300 ? '沈砚推开门，林晚见到了不该见的那个人。\r\n' : '') +
        (i === 525 ? '一枚新邮票落在门口。\r\n林晚推开门，沈砚低声问：“车还在吗？”\r\n' : '') +
        '　　“还有六分钟。”她抬头望了望对岸的灯火。\r\n'.repeat(150),
    ).join('')
  const buffer = Buffer.from(source)
  assert(buffer.length > 5 * 1024 * 1024)
  const at = (word) => source.replace(/\r\n/g, '\n').indexOf(word)
  const top = (word) =>
    page.waitForFunction((offset) => {
      const view = document.querySelector('.device-reader article')
      return (
        view &&
        [...view.children].find(
          (p) => p.getBoundingClientRect().bottom > view.getBoundingClientRect().top + 1,
        )?.dataset.offset === String(offset)
      )
    }, at(word))
  async function open(name) {
    await click('导入本机书籍')
    await page.getByLabel('本机书籍文件').setInputFiles({ name, buffer, mimeType: 'text/plain' })
    await page.locator('.device-reader [data-offset]').first().waitFor()
  }
  const sent = []
  const watch = (r) => {
    if (r.url().includes('/api/')) sent.push(r.url())
  }
  page.on('request', watch)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + '/#/shelf')
    await open('岸边来信.txt')
    const url = page.url()
    await top('题记')
    async function namesReady() {
      await page.waitForFunction(() => CSS.highlights?.get('pinix-name')?.size > 0)
    }
    await namesReady()
    await page.locator('.device-reader article').tap()
    await click('打开目录')
    await page.getByLabel('筛选章节').fill('第526章')
    await page.locator('.book-navigation .entry').click()
    await top('第526章')
    await namesReady()
    await click('阅读工具')
    await click('世界')
    const world = page.locator('.book-world')
    await world.locator('.clue').filter({ hasText: '林晚' }).click()
    assert.equal(await world.locator('nav button:enabled').count(), 2)
    await world.getByLabel('跳过未读部分').first().waitFor()
    assert(!/不该见/.test(await world.innerText()))
    await world.getByRole('button', { name: /沈砚站在北桥等林晚/ }).click()
    await page.waitForFunction(() => CSS.highlights?.get('pinix-source')?.size === 1)
    assert.equal(await page.locator('.device-reader article').getByText(/车还在吗/).count(), 0)
    await click('回到线索')
    await click('返回线索')
    await click('查已读原文')
    await page.getByLabel('已读中查找').fill('沈砚')
    await click('添加对照词')
    await page.getByLabel('对照词', { exact: true }).fill('邮票')
    await click('查找线索')
    const pair = world.getByRole('group', { name: '对照原句' })
    await pair.getByRole('button', { name: /读原句「沈砚」第1章/ }).waitFor()
    await click('下一处「沈砚」')
    assert.doesNotMatch(await pair.innerText(), /不该见/)
    const stamp = pair.getByRole('button', { name: /读原句「邮票」第526章/ })
    await stamp.click()
    await click('回到线索')
    assert.equal(await stamp.getAttribute('aria-current'), 'true')
    await click('关闭')
    await top('第526章')
    await page.locator('article p').filter({ hasText: '车还在吗' }).evaluate((p) => {
      const span = new Range()
      span.setStart(p.firstChild, 0)
      span.setEnd(p.firstChild, 2)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(span)
    })
    await click('查看线索')
    await world.getByRole('button', { name: /沈砚站在北桥等林晚/ }).waitFor()
    assert(!(await world.innerText()).includes('车还在吗'))
    await click('关闭')
    await click('阅读工具')
    await click('添加书签')
    await page.getByRole('button', { name: '移除当前书签' }).waitFor()
    await capture('device-reading')
    await page.goto('about:blank')
    await page.goto(base + '/')
    await top('第526章')
    assert.equal(page.url(), url)
    await click('阅读工具')
    await click('查找')
    await page.getByLabel('查找正文').fill('新邮票')
    await click('搜索本书')
    await page.locator('.book-navigation .entry').click()
    await top('一枚新邮票')
    await click('阅读工具')
    await click('排版')
    const font = page.getByRole('slider', { name: '字号', exact: true })
    const start = Number(await font.inputValue())
    await font.press('ArrowRight')
    assert.equal(Number(await font.inputValue()), start + 1)
    await click('深色')
    await click('关闭')
    await page.setViewportSize({ width: 724, height: 374 })
    await top('一枚新邮票')
    await page.setViewportSize({ width: 390, height: 844 })
    await click('回到原处')
    await top('第526章')
    await click('阅读工具')
    await click('返回')
    await click('书架选项')
    await click('管理书籍')
    await page.getByRole('button', { name: /岸边来信/ }).click()
    await page.getByLabel('书名', { exact: true }).fill('渡口来信')
    await click('保存')
    await page.getByRole('button', { name: /渡口来信/ }).waitFor()
    await click('完成')
    await open('同一本书改名.txt')
    assert.equal(page.url(), url)
    await top('第526章')
    const sentence = page.locator('.device-reader p').filter({ hasText: '新邮票' })
    await sentence.evaluate((el) => {
      const range = new Range()
      range.selectNodeContents(el)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(range)
    })
    await click('记想法')
    assert.equal(await page.getByLabel('同时摘录选文').isChecked(), false)
    const idea = '寄出后还可以再等一夜。'
    await page.getByLabel('我的想法').fill(idea)
    await click('去写作继续')
    assert.equal(await page.getByLabel('速记内容').inputValue(), idea)
    await click('速记来源')
    assert.equal(await page.getByText(/新邮票/).count(), 0)
    await click('回到原句')
    await top('一枚新邮票')
    assert.deepEqual(sent, [])
  } finally {
    page.off('request', watch)
  }
}
// The phone is online, but an imported book is private even in offline reading
// mode. Only the selected endpoint may receive the explicitly approved text.
export async function verifyReadingStudy({ browser, base }) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  const url = 'https://reader.invalid/v1'
  const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  const calls = []
  const start = '第1章　代取\n沈砚站在北桥等林晚。取件地址是月湖公馆。她捡起修车用的线手套。\n'
  const chapter =
    start +
    Array.from({ length: 16 }, (_, i) => '还剩' + (16 - i) + '分钟。她抬头看一眼站台上的钟。\n').join('')
  const rest = '第2章　访客\n电话里，他说那是老宅邸。\n' + '外面又下起了雨。\n'.repeat(60)
  const file = chapter + rest + '第3章　真名\n来人名叫陆远。'
  const study = page.locator('.study')
  const open = async (label) => {
    await click('阅读工具')
    await click('世界')
    await click(label)
  }
  try {
    await page.addInitScript(() => sessionStorage.setItem('pinix.offline', '1'))
    await page.route('https://reader.invalid/**', async (route) => {
      const req = route.request()
      assert.equal(req.url(), url + '/chat/completions')
      const { model, messages } = req.postDataJSON()
      const text = messages.at(-1).content
      calls.push({ model, text })
      const content =
        model === 'ask'
          ? '第一章写的是公馆。'
          : [
              text.split('\n').find((s) => s.includes('月湖公馆') || s.includes('还剩')),
              '来人名叫陆远。',
            ].join('\n')
      await route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: {
          choices: [{ message: { content }, finish_reason: 'stop' }],
          usage: model === 'ask' ? undefined : { prompt_tokens: 320, completion_tokens: 24 },
        },
      })
    })
    await page.goto(base + '/#/settings')
    await click('助手模型')
    await click('自定义 API')
    await page.getByLabel('API 地址').fill(url)
    await page.getByLabel('API Key').fill(crypto.randomUUID())
    await page.getByLabel('模型 ID', { exact: true }).fill('notes')
    await click('添加模型')
    await page.getByLabel('模型 ID 2').fill('ask')
    await click('保存')
    await click('分任务设置')
    await click(/^世界整理/)
    await click(/^notes/)
    await click(/^阅读问答/)
    await click(/^ask/)
    await click('关闭')
    await page.goto(base + '/#/shelf')
    await click('导入本机书籍')
    await page
      .getByLabel('本机书籍文件')
      .setInputFiles({ name: '试读.txt', mimeType: 'text/plain', buffer: Buffer.from(file) })
    await page.waitForFunction(() => CSS.highlights?.get('pinix-name')?.size > 0)
    await open('整理世界')
    const enabled = study.getByRole('switch')
    assert.equal(await enabled.getAttribute('aria-checked'), 'false')
    await click('更新到这里')
    assert.equal(calls.length, 0)
    await click('确认发送')
    await study.locator('.proof').first().waitFor()
    assert(!/陆远/.test(await study.innerText()))
    await click('更新到这里')
    await study.getByText('已整理过这些片段').waitFor()
    await enabled.click()
    await click('同意并开启')
    await page.locator('[role=switch][aria-checked=true]').waitFor()
    await click('返回线索')
    await click('关闭')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    for (let i = 0; i < 5 && calls.length < 2; i++) {
      await page.locator('article').evaluate((e) => {
        e.dispatchEvent(new WheelEvent('wheel', { deltaY: 320 }))
        e.scrollBy(0, 320)
      })
      await page.waitForTimeout(1800)
    }
    assert.deepEqual(
      calls.map((x) => x.model),
      ['notes', 'notes']
    )
    assert.equal(calls.map((c) => c.text.slice(0, c.text.lastIndexOf('\n\n'))).join(''), chapter)
    await open('问书')
    await page.getByLabel('想问的问题').fill('前几章用的是宅邸还是公馆？')
    await page.getByLabel('已读中找').check()
    await click('预览提问')
    const excerpts = study.locator('.excerpt-row')
    await excerpts.nth(1).waitFor()
    assert.match(await excerpts.first().innerText(), /月湖公馆/)
    assert.match(await excerpts.nth(1).innerText(), /老宅邸/)
    await excerpts.nth(1).getByText('只选这段').click()
    assert.equal(await excerpts.first().getByRole('button', { pressed: true }).count(), 0)
    assert.match(await excerpts.nth(1).innerText(), /R1/)
    await click('取消')
    assert.equal(calls.length, 2)
    await page.getByLabel('近三章已读').check()
    await click('预览提问')
    await click('确认发送')
    const match = study.getByRole('button', { name: /读原句「宅邸」/ })
    await match.click()
    await click('回到线索')
    assert.equal(await match.getAttribute('aria-current'), 'true')
    assert.equal(await study.locator('.proof').count(), 2)
    await click('返回线索')
    await click('整理世界')
    assert.equal(await enabled.getAttribute('aria-checked'), 'false')
    assert.deepEqual(
      calls.map((x) => x.model),
      ['notes', 'notes', 'ask']
    )
    assert(!JSON.stringify(calls).includes('陆远'))
  } finally {
    await page.close()
  }
}
