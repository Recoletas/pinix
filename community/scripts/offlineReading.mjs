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
        (i === 525 ? '一枚新邮票落在门口。\r\n' : '') +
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
    await page.locator('.device-reader article').tap()
    await click('打开目录')
    await page.getByLabel('筛选章节').fill('第526章')
    await page.locator('.book-navigation .entry').click()
    await top('第526章')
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
