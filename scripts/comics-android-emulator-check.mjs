// Run only against an explicitly named, disposable Android emulator.
// Books/channels/images are synthetic fixtures; no real provider is called.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { deflateSync } from 'node:zlib'
import { _android } from 'playwright'

const serial = process.env.COMIC_ANDROID_SERIAL
const avdName = process.env.COMIC_ANDROID_AVD
if (!serial?.startsWith('emulator-') || !avdName) throw new Error('Set COMIC_ANDROID_SERIAL and COMIC_ANDROID_AVD to a disposable test emulator')
const adb = process.env.ADB || (process.env.ANDROID_HOME ? path.join(process.env.ANDROID_HOME, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb')
const shell = (...args) => execFileSync(adb, ['-s', serial, 'shell', ...args], { encoding: 'utf8', windowsHide: true, timeout: 60000 }).trim()
assert.equal(shell('getprop', 'ro.boot.qemu.avd_name'), avdName, 'Unexpected AVD; refusing to clear application data')
const pkg = 'dev.pinax.mobile'
const root = path.resolve(process.env.OUT_DIR || 'tmp/comics-android-emulator')
fs.mkdirSync(root, { recursive: true })
const devices = await _android.devices({ omitDriverInstall: true })
const device = devices.find(item => item.serial() === serial)
assert.ok(device, 'The requested emulator is not connected')
const checks = []
let page
let requests = 0
let responseMode = 'success'
let releaseResponse
let activeRound = 0
const pageErrors = []

function png(red, green, blue) {
  const crc = data => {
    let value = 0xffffffff
    for (const byte of data) {
      value ^= byte
      for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
    }
    return (value ^ 0xffffffff) >>> 0
  }
  const chunk = (name, data) => {
    const type = Buffer.from(name)
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE(crc(Buffer.concat([type, data])))
    return Buffer.concat([length, type, data, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(32, 0)
  header.writeUInt32BE(32, 4)
  header[8] = 8
  header[9] = 2
  const pixels = Buffer.alloc(32 * (1 + 32 * 3))
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      const offset = y * 97 + 1 + x * 3
      pixels.set([red, green, blue], offset)
    }
  }
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]).toString('base64')
}
const images = [png(24, 74, 117), png(223, 149, 44)]

function check(label, condition) {
  checks.push({ round: activeRound, label, pass: Boolean(condition) })
  console.log(`${condition ? 'PASS' : 'FAIL'} Android round ${activeRound}: ${label}`)
  assert.ok(condition, label)
}
async function screenshot(name) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  // Android's compositor presents after the WebView layout/IME callbacks.
  await new Promise(resolve => setTimeout(resolve, 400))
  fs.writeFileSync(path.join(root, `round-${activeRound}-${name}.png`), await device.screenshot())
}
async function attach() {
  let view
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let pid
    try { pid = Number.parseInt(shell('pidof', pkg), 10) } catch { /* Activity launch is asynchronous. */ }
    view = device.webViews().find(item => item.pkg() === pkg && item.pid() === pid)
    if (view) break
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  assert.ok(view, 'The new application WebView did not appear')
  page = await view.page()
  page.setDefaultTimeout(45000)
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.locator('#app').waitFor()
  await page.locator('.app-shell').waitFor()
  await page.route('https://pinix-fixture.invalid/**', async route => {
    const headers = { 'access-control-allow-origin': 'https://localhost', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' }
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }
    requests += 1
    if (responseMode === 'hold') await new Promise(resolve => { releaseResponse = resolve })
    if (responseMode === 'save-failure') await page.evaluate(() => { window.__comicSaveFail = true })
    await route.fulfill({ status: responseMode === 'failure' ? 401 : 200, headers, contentType: 'application/json', body: JSON.stringify(responseMode === 'failure' ? { error: '测试渠道拒绝请求' } : { image: images[(requests - 1) % images.length] }) }).catch(() => {})
  })
  return page
}
function fixture(round) {
  const now = Date.now()
  const bookId = `comic-emulator-book-${round}`
  const sources = [1, 2].map(index => ({ id: `source-${round}-${index}`, schemaVersion: 2, projectId: bookId, source: { type: 'manual' }, sourceRefs: [], contentHash: `fixture-${round}-${index}`, kind: 'event', title: `合成场景 ${index}`, content: index === 1 ? '雨夜的蓝色城门。' : '清晨的橙色茶杯。', status: 'accepted', image: null, embeddedImagePresentations: [], createdAt: now, updatedAt: now }))
  const panels = sources.map((source, index) => ({
    id: `panel-${round}-${index + 1}`, order: index + 1, visual: source.content,
    frame: {
      kind: 'rect', gutter: 0.01,
      points: [
        { x: 0, y: index / 2 }, { x: 1, y: index / 2 },
        { x: 1, y: (index + 1) / 2 }, { x: 0, y: (index + 1) / 2 }
      ]
    },
    beat: { action: '', emotion: '', reveal: '', transition: '' }, dialogue: [], caption: '',
    continuityRefs: [{ refType: 'narrative-asset', refId: source.id, projectId: bookId }],
    referenceBindings: [], imageTakeIds: [], selectedTakeId: null, production: {},
    letteringObjects: [], generationStatus: 'idle', generationError: ''
  }))
  return {
    bookId,
    values: {
      writing_books: JSON.stringify([{ id: bookId, title: `模拟器合成测试 ${round}`, chapters: [], description: '', createdAt: new Date(now).toISOString() }]),
      narrative_assets_v1: JSON.stringify(sources),
      comic_pages_v1: JSON.stringify([{ id: `page-${round}`, schemaVersion: 5, projectId: bookId, title: `两格测试 ${round}`, sourceRefs: [], format: 'page-ltr', colorMode: 'color', layout: 'strip-4', canvas: { width: 1200, height: 1600, bleed: 36, safeInset: 48 }, panels, status: 'draft', revision: 1, createdAt: now, updatedAt: now }]),
      image_model_configs: JSON.stringify([{ id: 'emulator-fixture-channel', name: '离线测试图片通道', type: 'http', baseUrl: 'https://pinix-fixture.invalid/generate', apiKey: '', responsePath: 'image', requestTemplate: '{"prompt":"{{prompt}}","reference":"{{reference_image}}"}' }]),
      'pinax-device-language': JSON.stringify({ uiLocale: 'zh-CN', assistantLanguage: '' }),
      app_ui_zoom: '0.85'
    }
  }
}
async function chooseModel() {
  const trigger = page.locator('.image-model-picker__trigger').filter({ visible: true }).first()
  await trigger.click()
  const option = page.locator('.image-model-option').filter({ hasText: '离线测试图片通道' })
  const geometry = await option.evaluate(element => {
    const box = element.getBoundingClientRect()
    const edit = element.querySelector('button').getBoundingClientRect()
    return { height: box.height, editWidth: edit.width, editHeight: edit.height, hit: element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) }
  })
  check('模型弹窗触控定位正确、编辑按钮44px', geometry.hit && geometry.height >= 44 && geometry.editWidth >= 43.9 && geometry.editHeight >= 43.9)
  if (activeRound === 1) await screenshot('model-picker')
  shell('input', 'keyevent', '4')
  await page.locator('.image-model-overlay').waitFor({ state: 'hidden' })
  check('系统返回关闭模型弹窗并留在漫画页', await trigger.isVisible())
  await trigger.click()
  await option.click()
}
async function selectPanel(index) {
  await page.getByRole('button', { name: `编辑第 ${index} 格`, exact: true }).click()
}
async function ready() {
  await page.waitForFunction(() => !document.querySelector('.comic-panel__generate-btn')?.disabled)
}
async function seed(round) {
  activeRound = round
  shell('am', 'force-stop', pkg)
  shell('pm', 'clear', pkg)
  shell('am', 'start', '-n', `${pkg}/.MainActivity`)
  await attach()
  const data = fixture(round)
  await page.evaluate(values => { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value) }, data.values)
  await page.reload()
  await page.locator('.app-shell').waitFor()
  await page.goto(`https://localhost/#/comics?bookId=${data.bookId}`)
  await page.getByRole('radio', { name: '分格编辑', exact: true }).click()
  await chooseModel()
  responseMode = 'success'
  requests = 0
  check('真实 Android WebView 与原生桥', await page.evaluate(() => window.Capacitor?.getPlatform() === 'android' && window.Capacitor?.isNativePlatform()))
  return data
}
const storedPage = () => page.evaluate(() => JSON.parse(localStorage.getItem('comic_pages_v1'))[0])

try {
  const version = { android: shell('getprop', 'ro.build.version.release'), api: shell('getprop', 'ro.build.version.sdk'), model: device.model(), webview: shell('dumpsys', 'webviewupdate').split('\n').find(line => line.includes('Current WebView package'))?.trim() || 'unknown' }
  fs.writeFileSync(path.join(root, 'device.json'), JSON.stringify(version, null, 2))
  console.log(JSON.stringify(version))
  const first = await seed(1)
  const generate = () => page.locator('.comic-panel__generate-btn')
  await generate().click()
  await ready()
  const firstId = (await storedPage()).panels[0].selectedTakeId
  await selectPanel(2)
  await generate().click()
  await ready()
  let saved = await storedPage()
  check('两格连续生成且图片归属独立', requests === 2 && Boolean(firstId) && saved.panels[0].selectedTakeId === firstId && Boolean(saved.panels[1].selectedTakeId) && saved.panels[1].selectedTakeId !== firstId)
  const ids = saved.panels.map(panel => panel.selectedTakeId)
  await screenshot('two-panels')
  shell('input', 'keyevent', '3')
  shell('am', 'force-stop', pkg)
  shell('am', 'start', '-n', `${pkg}/.MainActivity`)
  await attach()
  await page.goto(`https://localhost/#/comics?bookId=${first.bookId}`)
  await page.getByRole('radio', { name: '分格编辑', exact: true }).click()
  await page.locator('.comic-editor__mobile-result img').waitFor()
  saved = await storedPage()
  check('后台与强制关闭后重开恢复 WebView 工作区', saved.panels.every((panel, index) => panel.selectedTakeId === ids[index]) && await page.locator('.comic-editor__mobile-result img').getAttribute('src') !== '')
  check('强停后自动回到第二格', await page.getByRole('button', { name: '编辑第 2 格', exact: true }).getAttribute('aria-pressed') === 'true')
  await selectPanel(1)
  await page.getByRole('button', { name: '查看第 1 格大图', exact: true }).click()
  shell('input', 'keyevent', '4')
  await page.getByRole('dialog', { name: '漫画大图比较' }).waitFor({ state: 'hidden' })
  check('Android 系统返回关闭大图并留在编辑页', await page.locator('.comic-panel__generate-btn').isVisible())
  check('重开仍使用原来选择的图片模型', (await page.locator('.image-model-picker__trigger').filter({ visible: true }).first().innerText()).includes('离线测试图片通道'))
  await screenshot('reopened')
  const exactPair = async () => {
    await page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll('.comic-editor__panel-strip img')]
      return imgs.length === 2 && imgs.every(img => img.complete)
    })
    return page.evaluate(expected => [...document.querySelectorAll('.comic-editor__panel-strip img')].every(
      (img, index) => img.naturalWidth === 32 && img.naturalHeight === 32 && img.src === expected[index]
    ), images)
  }
  check('强停后两个缩略图的完整内容与顺序一致', await exactPair())
  // Inject loss only for the two images just created by this fixture.
  const removeBinaries = targets => page.evaluate(async ({ ids, bookId }) => {
    const assets = JSON.parse(localStorage.getItem('media_assets_v1'))
    if (!ids.every(id => assets.some(asset => asset.id === id && asset.projectId === bookId &&
        asset.purpose === 'comic-panel' && /^[a-f0-9]{64}$/.test(asset.generationParams?.comicImageSha256)))) return false
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('pinax-media')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('assets', 'readwrite')
        const store = tx.objectStore('assets')
        for (const id of ids) store.delete(id)
        const remaining = store.getAllKeys()
        tx.oncomplete = () => resolve(ids.every(id => !remaining.result.includes(id)))
        tx.onabort = () => reject(tx.error)
      })
    } finally { db.close() }
  }, { ids: targets, bookId: first.bookId })
  const removed = await removeBinaries(ids)
  check('仅移除合成两图的 IndexedDB 内容，保留归属与校验信息', removed)
  shell('input', 'keyevent', '3')
  shell('am', 'force-stop', pkg)
  shell('am', 'start', '-n', `${pkg}/.MainActivity`)
  await attach()
  await page.goto(`https://localhost/#/comics?bookId=${first.bookId}`)
  await page.getByRole('radio', { name: '分格编辑', exact: true }).click()
  check('主库缺图后从 Android 缓存恢复原图且不重发请求', await exactPair() && requests === 2)
  await screenshot('cache-restored')
  const primaryPair = () => page.evaluate(async ({ ids, expected }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('pinax-media')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const store = db.transaction('assets').objectStore('assets')
      const data = await Promise.all(ids.map(id => new Promise((resolve, reject) => {
        const request = store.get(id)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          if (!request.result) return resolve(null)
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(request.result)
        }
      })))
      return data.every((value, index) => value === expected[index])
    } finally { db.close() }
  }, { ids, expected: images })
  check('主库中重新读出两张完整图片', await primaryPair())
  assert.ok(await removeBinaries([ids[0]]))
  await page.addInitScript(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'assets' && window.__rejectImageRestore) {
        this.transaction.abort()
        return
      }
      return add.apply(this, args)
    }
    window.__rejectImageRestore = true
  })
  await page.reload()
  await page.getByRole('radio', { name: '分格编辑', exact: true }).click()
  const retryWrite = page.getByRole('button', { name: '重试写回' })
  await retryWrite.waitFor()
  check('写回失败可见缓存原图，主库仍缺图', await exactPair() && !await primaryPair())
  await screenshot('cache-only')
  await page.evaluate(() => { window.__rejectImageRestore = false })
  await retryWrite.click()
  await retryWrite.waitFor({ state: 'hidden' })
  check('重试写回只补回原图，不发送生成请求', await primaryPair() && requests === 2)
  // Simulate a legacy reference without a recovery copy, leaving panel 2 intact.
  assert.ok(await removeBinaries([ids[0]]))
  await page.evaluate(id => {
    const assets = JSON.parse(localStorage.getItem('media_assets_v1'))
    delete assets.find(asset => asset.id === id).generationParams.comicImageSha256
    localStorage.setItem('media_assets_v1', JSON.stringify(assets))
  }, ids[0])
  await page.reload()
  await page.getByRole('radio', { name: '分格编辑', exact: true }).click()
  await page.getByRole('button', { name: '重新读取', exact: true }).click()
  await page.getByText('仍未找到图片', { exact: false }).first().waitFor()
  saved = await storedPage()
  check('旧图缺失时保留分镜和引用，重读不生图且不影响另一格',
    requests === 2 && saved.panels.every((panel, index) => panel.selectedTakeId === ids[index] && panel.visual) &&
    await page.locator('.comic-editor__panel-strip button').nth(1).locator('img').getAttribute('src') === images[1])
  await screenshot('missing-image')

  await seed(2)
  responseMode = 'failure'
  await generate().click()
  await ready()
  saved = await storedPage()
  check('401 失败保留两格描述并允许重试', saved.panels.length === 2 && saved.panels[0].visual.includes('城门') && !saved.panels[0].pendingGeneration && await page.locator('.comic-editor__panel-notice.is-error').isVisible())
  responseMode = 'success'
  await generate().click()
  await ready()
  check('失败后可继续生成', Boolean((await storedPage()).panels[0].selectedTakeId))
  responseMode = 'hold'
  await generate().click()
  await page.locator('.comic-editor__wait').waitFor()
  await page.getByRole('button', { name: '停止等待', exact: true }).filter({ visible: true }).click()
  await page.locator('[data-test="comic-unknown-1"]').waitFor()
  releaseResponse?.()
  const count = requests
  await page.reload()
  await page.getByRole('radio', { name: '分格编辑', exact: true }).click()
  await page.locator('[data-test="comic-unknown-1"]').waitFor()
  check('停止等待保留未知状态，刷新不重复请求', requests === count && Boolean((await storedPage()).panels[0].pendingGeneration))
  await screenshot('unknown-request')
  await page.getByRole('button', { name: '清除未知记录', exact: true }).click()
  await ready()

  await seed(3)
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'comic_pages_v1' && window.__comicSaveFail) throw new DOMException('fixture quota', 'QuotaExceededError')
      return original.call(this, key, value)
    }
  })
  responseMode = 'save-failure'
  await generate().click()
  await page.locator('[data-test="comic-quick-persist-retry"]').waitFor()
  const beforeRetry = requests
  await screenshot('save-failure')
  await page.evaluate(() => { window.__comicSaveFail = false })
  await page.getByRole('button', { name: '只重试保存', exact: true }).filter({ visible: true }).click()
  await ready()
  check('WebView 媒体保存故障只补保存、不再调用模型', requests === beforeRetry && (await storedPage()).panels[0].imageTakeIds.length === 1)
  const field = page.getByPlaceholder('主体、动作、环境、光线与构图', { exact: true })
  await field.click()
  await page.waitForFunction(() => document.documentElement.classList.contains('pinax-keyboard-open'))
  await new Promise(resolve => setTimeout(resolve, 500))
  await field.scrollIntoViewIfNeeded()
  const keyboardGeometry = await page.evaluate(() => { const field = document.querySelector('textarea[placeholder="主体、动作、环境、光线与构图"]').getBoundingClientRect(); return { bottom: field.bottom, height: Math.min(innerHeight, visualViewport?.height || innerHeight), width: innerWidth } })
  check('原生键盘出现时底栏收起，画面输入可见', !await page.locator('.comic-studio__mobile-nav').isVisible() && keyboardGeometry.bottom <= keyboardGeometry.height + 1)
  await screenshot('keyboard')
  shell('input', 'keyevent', '4')
  await page.waitForFunction(() => !document.documentElement.classList.contains('pinax-keyboard-open'))
  await page.locator('.comic-studio__mobile-menu summary').click()
  await page.getByRole('button', { name: '使用深色界面', exact: true }).click()
  await screenshot('dark-portrait')
  shell('settings', 'put', 'system', 'accelerometer_rotation', '0')
  shell('settings', 'put', 'system', 'user_rotation', '1')
  await page.waitForFunction(() => innerWidth > innerHeight)
  await page.waitForFunction(() => Math.abs(document.querySelector('.comic-studio').getBoundingClientRect().width - innerWidth) < 2)
  check('横屏填满视口且无横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await screenshot('dark-landscape')
  shell('settings', 'put', 'system', 'user_rotation', '0')
  check('应用没有 WebView 未捕获异常', pageErrors.length === 0)
} catch (error) {
  if (page) await screenshot('failure').catch(() => {})
  fs.writeFileSync(path.join(root, 'failure.txt'), `${error.stack}\n${pageErrors.join('\n')}`)
  throw error
} finally {
  fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify({ evidence: 'Android emulator, installed debug APK and native WebView', syntheticFixtures: true, realProvider: false, nativeMediaFileAck: 'not covered; depends on group A', checks }, null, 2))
  await device.close()
}
console.log(`Android emulator: ${checks.filter(item => item.pass).length}/${checks.length} across 3 isolated application-data rounds`)
