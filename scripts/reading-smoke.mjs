// Run the portable issue with the network disabled. No account, API, or community state.
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(5000)
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) issues.push(request.url())
  })
  const open = async (title) => {
    await page.getByRole('link', { name: title }).first().tap()
    await page.getByRole('heading', { name: title, level: 1, exact: true }).waitFor()
  }
  const home = () => page.getByRole('link', { name: '回到首页' }).last().tap()
  await page.goto(new URL('../out/reading/index.html', import.meta.url).href)
  await open('本店不收成双的袜子')
  await page.getByRole('button', { name: '放大插画《三个纳特》' }).tap()
  await page.getByRole('button', { name: '关闭大图' }).waitFor()
  await page.goBack()
  await page.getByRole('button', { name: '关闭大图' }).waitFor({ state: 'hidden' })
  await open('手套上的两只耗子')
  await home()
  await open('致楼梯下的储物间')
  await open('达力的回信')
  const passage = '我下楼去数了数。'
  await page.getByText(passage).evaluate((el) => el.scrollIntoView())
  await page.getByRole('button', { name: '返回', exact: true }).tap()
  await home()
  await page.getByRole('link', { name: '书架' }).tap()
  await page.getByRole('link', { name: new RegExp(passage) }).tap()
  await page.waitForFunction((text) => {
    const p = [...document.querySelectorAll('p')].find((el) => el.textContent === text)
    return p && Math.abs(p.getBoundingClientRect().top - parseFloat(getComputedStyle(p).scrollMarginTop)) < 1
  }, passage)
  await page.getByRole('button', { name: '放大插画《一道裂缝》' }).waitFor()
  await open('信封背面的地址')
  await home()
  await page.getByRole('link', { name: '读第一章' }).tap()
  await page.getByRole('heading', { name: '一封退信' }).waitFor()
  await page.locator('figure img').evaluate((img) => img.decode())
  await open('钟表街十七号')
  await open('钟表匠的一生')
  await home()
  await page.getByRole('link', { name: '重读第一章' }).waitFor()
  await page.getByRole('link', { name: '搜索', exact: true }).tap()
  const search = page.getByRole('searchbox')
  await search.fill('柯南')
  await page.getByText('米花町的猫头鹰不送死信').waitFor()
  await search.fill('赫敏')
  await page.getByText('没有找到相关篇目').waitFor()
  assert.deepEqual(issues, [])
  process.stdout.write('Pinix N0 OK · offline · three reading paths · resume · gallery back · public search\n')
} finally {
  await browser.close()
}
