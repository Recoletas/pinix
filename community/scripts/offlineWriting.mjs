import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import JSZip from 'jszip'

// Continue the installed, offline mobile journey. No dev server imports or database seeding.
export async function verifyOfflineWriting({ browser, page, base, capture }) {
  const source = await readFile(new URL('../../public/pinax-icon-192.png', import.meta.url))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const saved = () => page.getByText('已存本机', { exact: true }).waitFor()
  const sent = []
  const watch = (r) => {
    if (r.url().includes('/api/')) sent.push(r.url())
  }
  page.on('request', watch)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/#/writing')
  await click('写第一句')
  const note = page.getByLabel('速记内容')
  await note.waitFor()
  assert(await note.evaluate((el) => el === document.activeElement))
  const line = '“还有六分钟。”'
  await note.fill(line)
  await click('返回写作')
  await page.getByRole('button', { name: line, exact: true }).click()
  assert.equal(await note.inputValue(), line)
  await click('参考图')
  await page
    .getByLabel('选择私密参考图')
    .setInputFiles({ name: '参考.png', mimeType: 'image/png', buffer: source })
  await page.getByRole('button', { name: '预览参考图 1' }).waitFor()
  await saved()
  const back = () =>
    page.evaluate(() =>
      document.dispatchEvent(new Event('pinax:mobile-back', { bubbles: true, cancelable: true })),
    )
  await click('预览参考图 1')
  await page.locator('.van-image-preview').waitFor()
  await back()
  await page.locator('.van-image-preview').waitFor({ state: 'hidden' })
  await click('移除参考图 1')
  await page.locator('.van-dialog:focus').waitFor()
  await back()
  await page.locator('.van-dialog').waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: '预览参考图 1' }).waitFor()
  await back()
  await page.getByRole('button', { name: '关闭' }).waitFor({ state: 'hidden' })
  await click('返回写作')
  await click('新建作品')
  await page.getByLabel('书名', { exact: true }).fill('北岸的钟')
  await click('开始写作')
  const area = page.getByLabel('章节正文')
  const before = '他没有抬头。\n'
  await area.fill(before)
  await click('返回写作')
  await click('速记')
  await click('管理' + line)
  await click('归入作品')
  await click('北岸的钟')
  await page.getByRole('button', { name: '关闭' }).waitFor({ state: 'hidden' })
  await page.locator('.continue').click()
  await click('速记')
  await page.getByText(/本书构思/).waitFor()
  await page.getByRole('button', { name: new RegExp(line) }).click()
  await page.waitForFunction((t) => document.querySelector('textarea')?.value === t, before + line)
  await saved()
  await click('更多')
  await click('撤销')
  assert.equal(await area.inputValue(), before)
  await click('更多')
  await click('重做')
  assert.equal(await area.inputValue(), before + line)
  await click('章节')
  await click('新建章节')
  await page.getByLabel('章名', { exact: true }).fill('下一趟船')
  await click('开始写作')
  await page.getByText('下一趟船', { exact: true }).waitFor()
  const next = '汽笛响了两次，岸上少了一个人。'
  await area.fill(next)
  await saved()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await area.waitFor()
  assert.equal(await area.inputValue(), next)
  await click('章节')
  await click('第 1 章')
  await page.getByText('第 1 章', { exact: true }).waitFor()
  assert.equal(await area.inputValue(), before + line)
  await page.setViewportSize({ width: 390, height: 442 })
  const lines = await area.evaluate((el) => {
    const s = getComputedStyle(el)
    return Math.floor(
      (el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)) / parseFloat(s.lineHeight),
    )
  })
  assert(lines >= 8)
  await capture('writing')
  await click('返回写作')
  await click('写作选项')
  const download = page.waitForEvent('download')
  await click('备份私稿和参考图')
  const buffer = await readFile(await (await download).path())
  const fresh = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    fresh.on('request', watch)
    await fresh.goto(base + '/#/writing')
    const file = fresh.getByLabel('选择书稿或备份')
    const bundle = { name: '私稿.zip', mimeType: 'application/zip', buffer }
    await file.setInputFiles(bundle)
    await fresh.getByRole('button', { name: '确认导入' }).click()
    await fresh.locator('.continue').click()
    const restored = fresh.getByLabel('章节正文')
    await restored.waitFor()
    assert.equal(await restored.inputValue(), before + line)
    await fresh.getByRole('button', { name: /参考图/ }).click()
    const photo = fresh.locator('.open-photo img')
    await photo.waitFor()
    await photo.evaluate((img) => img.decode())
    await fresh.getByRole('button', { name: '关闭' }).click()
    await fresh.getByRole('button', { name: '返回写作' }).click()
    await fresh.getByRole('button', { name: '写作选项' }).click()
    const again = fresh.waitForEvent('download')
    await fresh.getByRole('button', { name: '备份私稿和参考图' }).click()
    const copy = await JSZip.loadAsync(await readFile(await (await again).path()))
    const images = copy.file(/^images\//)
    assert.equal(images.length, 1)
    assert.deepEqual(await images[0].async('nodebuffer'), source)
    await file.setInputFiles(bundle)
    await fresh
      .getByText(/本机已有，不覆盖/)
      .first()
      .waitFor()
    assert.equal(await fresh.getByRole('button', { name: '确认导入' }).count(), 0)
    assert.deepEqual(sent, [])
  } finally {
    page.off('request', watch)
    await fresh.close()
  }
}
