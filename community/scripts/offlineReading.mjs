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
    await world.locator('.line').first().click()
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
    await world.locator('.line').last().waitFor()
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
    await page.getByLabel('字号').press('ArrowRight')
    await click('深色')
    await click('关闭')
    await page.setViewportSize({ width: 724, height: 374 })
    await top('一枚新邮票')
    await page.setViewportSize({ width: 390, height: 844 })
    await click('回到原处')
    await top('第526章')
    await click('阅读工具')
    await click('返回')
    await open('同一本书改名.txt')
    assert.equal(page.url(), url)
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
