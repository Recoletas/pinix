import assert from 'node:assert/strict'

// A simulated personal endpoint: exercise actual file selection, scopes, consent,
// proof links and the cross-chapter request without any network credentials.
export async function verifyReadingWorld({ browser, base }) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 704 },
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
    serviceWorkers: 'block',
  })
  const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  const read = async () => {
    await click('阅读工具')
    await click('世界')
    await click('整理世界')
    await click(/更新到这里|更新至当前章/)
  }
  const changes = page.locator('.deltas')
  const key = crypto.randomUUID()
  const calls = []
  const transfer = '林晚把八号票交给沈砚。'
  const title = '调度员陆成海站在钟楼下。'
  const alias = '车队都管陆成海叫老陆。'
  const file = [
    '第1章　换班',
    title,
    alias,
    transfer,
    '她抬头看了一眼站台上的钟。\n'.repeat(25),
    '第2章　北桥',
    '老陆把车开到北桥。林晚站在船头。',
    '林晚从北桥出发，经过柳桥，走进春和剧院。',
    '送货的船开走了。\n'.repeat(48),
    '第3章　未到的明天',
    '秘密是二十七号。',
  ].join('\n')
  const move = [transfer, '交接', '林晚', '交给', '沈砚', '八号票']
  const rows = (entries, data) => ({
    rows: entries.map(([quote, kind, ...words]) => {
      const source = data.find((s) => s.text.includes(quote))
      assert.ok(source)
      return { refs: [source.ref], kind, words, status: '明示' }
    }),
  })
  try {
    await page.addInitScript(() => sessionStorage.setItem('pinix.offline', '1'))
    await page.route('https://reader.invalid/**', async (route) => {
      const req = route.request()
      assert(req.headers().authorization === 'Bearer ' + key)
      const { messages, tools, response_format: schema } = req.postDataJSON()
      if (schema) assert.equal(schema.json_schema.strict, true)
      else assert.equal(tools[0].function.name, 'world_delta')
      const { data, known } = JSON.parse(messages.at(-1).content)
      const body = data.map((d) => d.text).join('')
      assert(!body.includes('秘密是'))
      calls.push({ body, known })
      const result =
        body === transfer
          ? rows([move, [transfer, '事件', '林晚', '交给', '八号票']], data)
          : body.includes(title)
            ? rows(
                [
                  [title, '身份', '陆成海', '调度员'],
                  [alias, '称呼', '老陆', '陆成海'],
                  move,
                  [transfer, '交接', '沈砚', '交给', '林晚', '八号票'],
                ],
                data,
              )
            : rows([], data)
      const message = schema
        ? { content: JSON.stringify(result) }
        : {
            tool_calls: [
              {
                id: '1',
                type: 'function',
                function: { name: 'world_delta', arguments: JSON.stringify(result) },
              },
            ],
          }
      await route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: {
          choices: [{ message, finish_reason: schema ? 'stop' : 'tool_calls' }],
          usage: { prompt_tokens: 320, completion_tokens: 80 },
        },
      })
    })
    await page.goto(base + '/#/settings')
    await click('助手模型')
    await click('自定义 API')
    await page.getByLabel('API 地址').fill('https://reader.invalid/v1')
    await page.getByLabel('API Key').fill(key)
    await page.getByLabel('模型 ID', { exact: true }).fill('delta')
    await page.getByLabel('在此浏览器记住密钥').check()
    await click('保存')
    await page.getByText(/请确认这是个人设备/).waitFor()
    await page.getByLabel(/这是我的个人/).check()
    await page.locator('summary').filter({ hasText: '世界整理' }).click()
    await click('验证严格 JSON')
    await page.getByText(/严格 JSON已验证/).waitFor()
    await click('验证整理工具')
    await page.getByText(/工具已验证/).waitFor()
    await click('保存')
    await page.getByText('已在此浏览器保存').waitFor()
    await click('分任务设置')
    await click(/^世界整理/)
    await click(/^delta/)
    await click('关闭')
    await page.goto(base + '/#/')
    await page.reload()
    const pick = page.waitForEvent('filechooser')
    await click(/^导入 TXT/)
    await (await pick).setFiles({ name: '夜班手记.txt', mimeType: 'text/plain', buffer: Buffer.from(file) })
    await page.waitForFunction(() => CSS.highlights?.get('pinix-name')?.size)
    await read()
    assert.deepEqual(
      calls.map((c) => c.body),
      [transfer, transfer],
    )
    await click('确认发送')
    await changes.getByText('本次整理').waitFor()
    await page.getByText(/1 条未通过核对/).waitFor()
    const graph = page.locator('.connections .chart')
    await graph.getByRole('button', { name: /林晚 → 沈砚.*交给/, pressed: true }).waitFor()
    await graph.getByRole('button', { name: '沈砚', exact: true, pressed: false }).click()
    await click(/查看 3 条/)
    await graph.getByRole('button', { name: '沈砚', exact: true, pressed: true }).waitFor()
    await changes
      .getByRole('button', { name: /调度员/ })
      .first()
      .click()
    await click('确认')
    await changes.getByText('身份 · 已确认').waitFor()
    await changes
      .getByRole('button', { name: /老陆.*陆成海/ })
      .first()
      .click()
    await click('合并为陆成海')
    await changes.getByText('已合并称呼').waitFor()
    await changes.getByRole('button', { name: /收起/ }).click()
    await changes.getByRole('button', { name: '查看原句 1' }).click()
    await click('回到线索')
    await click('关闭')
    await read()
    await page.locator('.excerpt-row p').first().waitFor()
    assert.deepEqual(await page.locator('.excerpt-row p').allTextContents(), [transfer])
    assert.equal(calls.length, 3)
    await click('重选已读原文')
    await page.locator('.excerpt-row p').filter({ hasText: title }).first().waitFor()
    assert.equal(calls.length, 3)
    await click('关闭')
    await page.reload()
    await page.waitForFunction(() => CSS.highlights?.get('pinix-name')?.size)
    await click('阅读工具')
    await click('下一章')
    await page.waitForFunction(() =>
      [...(CSS.highlights?.get('pinix-name') || [])].some(
        (r) => Number(r.startContainer.parentNode.dataset.offset) > 300,
      ),
    )
    await read()
    await page.getByText(/附上已确认名册/).click()
    await click('移除')
    await page.getByText(/附上已确认名册 · 0 人/).waitFor()
    await click('恢复名册')
    await page.getByText(/附上已确认名册 · 1 人/).waitFor()
    assert.equal(calls.length, 3)
    await click('确认发送')
    await page.getByText('已核对，没有新变化。').waitFor()
    assert.equal(calls.length, 4)
    assert.deepEqual(calls[3].known, [{ id: 'K1', name: '陆成海', aliases: ['老陆'], identity: '调度员' }])
    assert(!calls[3].body.includes(title))
    assert(calls[3].body.includes('老陆把车开到北桥'))
    await click('返回线索')
    await click('地点')
    const path = page.getByRole('region', { name: '人物与地点' })
    await path.getByRole('button', { name: '查看柳桥' }).click()
    await click('返回线索')
    await path.getByText('林晚从北桥出发，经过柳桥，走进春和剧院。').click()
    await click('回到线索')
    await path.getByRole('button', { name: '查看春和剧院' }).waitFor()
    assert.equal(calls.length, 4)
    assert(!(await page.evaluate((k) => JSON.stringify([localStorage, sessionStorage]).includes(k), key)))
  } finally {
    await page.close()
  }
}
