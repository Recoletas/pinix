import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import pg from 'pg'
import { runScenarios } from './scenarios.mjs'

// A complete journey has its own real API, database and accounts. Keeping the
// scenarios independent also leaves the production login and write limits intact.
const journey = process.argv.find((arg) => arg.startsWith('--journey='))?.split('=')[1]
const desktop = process.argv.indexOf('--desktop')
if (!journey) {
  const runs = []
  if (process.argv.includes('--browser') || process.env.PINIX_BROWSER === '1') runs.push('mobile','release')
  if (desktop !== -1) runs.push('desktop', 'relay')
  for (const run of runs)
    execFileSync(process.execPath, [...process.argv.slice(1), '--journey=' + run], { stdio: 'inherit' })
}

// Exercise the production HTTP handlers in a disposable database. No user's works, sessions or provider.
const dbURL = new URL(process.env.DATABASE_URL)
const admin = new pg.Client({ connectionString: dbURL.href })
const database = 'pinix_verify_' + randomBytes(9).toString('hex')
const invocations = []
const page = await readFile(new URL('../../public/pinax-icon-192.png', import.meta.url), 'base64')
const provider = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  invocations.push({ auth: req.headers.authorization, request: JSON.parse(body) })
  res.setHeader('Content-Type', 'application/json')
  if (body.includes('fixture-insufficient')) {
    res.writeHead(402)
    return res.end('{}')
  }
  if (req.url.startsWith('/sdapi/')) {
    // Leave time for the client to disconnect after the provider received the request.
    setTimeout(() => res.end(JSON.stringify({ images: [page] })), 150)
    return
  }
  const { tools, messages } = invocations.at(-1).request
  if (tools && body.includes('对白还剩几分钟') && !messages.some(m => m.role === 'tool')) {
    const tool_calls = ['六分钟', '六分钟|分钟|阿禾'].map((query, i) => ({
      id: 'timer-' + i,
      type: 'function',
      function: { name: 'find_in_book', arguments: JSON.stringify({ query }) },
    }))
    return res.end(JSON.stringify({
      choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls } }],
      usage: { total_tokens: 172 },
    }))
  }
  const content = body.includes('邮票从门缝里滑进来')
    ? '**短标题：** 《第七封信》\n\n**正文：**\n\n一张邮票从门缝里滑进来。\n\n“这次，你先看。”'
    : body.includes('逐句判断')
      ? JSON.stringify({ items: [{ result: '矛盾', sentence: 2, basis: 1, reason: '与手里的船票相反。' }] })
      : '窗外，钟声迟了一拍。'
  res.end(
    JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content } }],
      usage: { total_tokens: 172 },
    }),
  )
})
provider.listen(0, '127.0.0.1')
await once(provider, 'listening')
const site = createServer()
site.listen(0, '127.0.0.1')
await once(site, 'listening')
const port = String(site.address().port)
await new Promise((done) => site.close(done))
dbURL.pathname = '/' + database
const privateDir = await mkdtemp(resolve(tmpdir(), 'pinix-relay-'))
Object.assign(process.env, {
  PINIX_PRIVATE_DIR: privateDir,
  DATABASE_URL: dbURL.href,
  COMMUNITY_ORIGIN: 'http://127.0.0.1:' + port,
  PORT: port,
  PINIX_HOST: '127.0.0.1',
  BETTER_AUTH_SECRET: randomBytes(40).toString('hex'),
  PINIX_ALLOW_BYOK: 'true',
  PINIX_PINAX_ENDPOINT: '',
  PINIX_TEXT_PROFILES: '[]',
  PINIX_MODEL_NAME: '',
  PINIX_VISION_MODEL_NAME: '',
  PINIX_VISION_AS_TEXT: 'true',
  PINIX_INVITE_CODE: 'atlas',
  PINIX_ALLOWED_ORIGINS: '',
  PINIX_BLOCKED_TERMS: '代开发票',
  PINIX_API_URL: 'http://127.0.0.1:' + provider.address().port + '/v1/chat/completions',
  PINIX_MODEL: 'local-fixture',
  PINIX_API_KEY: 'fixture-grant',
  PINIX_FREE_TRIALS: '1',
  PINIX_DAILY_TRIALS: '2',
  PINIX_VISION_API_URL: 'http://127.0.0.1:' + provider.address().port + '/v1/chat/completions',
  PINIX_VISION_MODEL: 'vision-fixture',
  PINIX_VISION_API_KEY: 'vision-grant',
  PINIX_IMAGE_API_URL: 'http://127.0.0.1:' + provider.address().port,
  PINIX_IMAGE_MODEL: 'drawing-fixture',
  PINIX_IMAGE_TYPE: 'sd_webui',
  PINIX_IMAGE_API_KEY: 'image-grant',
  PINIX_IMAGE_REFERENCE: 'true',
  PINIX_IMAGE_ENGLISH_PROMPT: 'false',
  PINIX_DAILY_VISION: '2',
  PINIX_DAILY_DRAWINGS: '2',
})
let db,
  server,
  created = false
try {
  await admin.connect()
  await admin.query('CREATE DATABASE "' + database + '"')
  created = true
  execFileSync(process.execPath, [fileURLToPath(new URL('../server/seed.mjs', import.meta.url)), '--fixtures'], {
    stdio: 'inherit',
  })
  db = (await import('../server/database.mjs')).pool
  server = (await import('../server/index.mjs')).server
  if (!server.listening) await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const api = async (who, path, body, status = 200) => {
    const headers = {}
    if (who?.token) headers.authorization = 'Bearer ' + who.token
    if (who?.guest) headers['X-Pinix-Guest'] = who.guest
    if (who?.temp) headers['X-Pinix-Temporary'] = who.temp
    if (body !== undefined) headers['content-type'] = body instanceof Blob ? body.type : 'application/json'
    const res = await fetch(base + '/api/community/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body instanceof Blob ? body : JSON.stringify(body),
    })
    if (res.headers.get('content-type') === 'application/octet-stream') {
      assert.equal(res.status, status)
      return Buffer.from(await res.arrayBuffer())
    }
    const json = await res.json()
    assert.equal(res.status, status, path + ' — ' + res.status + ' ' + (json.error || ''))
    return json
  }
  if (!journey) await runScenarios({ base, db, api, invocations })
  else {
    const join = async (name, email) => {
      const info = {
        name,
        email: email + '@example.org',
        password: randomBytes(16).toString('hex'),
        invite: 'atlas',
      }
      return { ...info, ...(await api(null, 'join', info)) }
    }
    const fixture = { base, api, owner: await join('春山', 'spring'), writer: await join('林深', 'forest') }
    if(journey==='release'){
      const {verifyRelease}=await import('./release.mjs')
      await verifyRelease(fixture)
    }else if (journey === 'mobile') {
      const { checkMobile } = await import('./mobile.mjs')
      await checkMobile(fixture)
    } else {
      assert(['desktop', 'relay'].includes(journey))
      const root = process.argv[desktop + 1]
      assert(root && desktop >= 0, '请在 --desktop 后提供本地 Pinax 仓库位置')
      const entry = pathToFileURL(resolve(root, 'scripts/ci/pinix-exchange.mjs'))
      const { verifyPinixDesktop } = await import(entry.href)
      await verifyPinixDesktop({ ...fixture, relay: journey === 'relay' })
    }
  }
} finally {
  provider.close()
  if (server) await new Promise((done) => server.close(done))
  await rm(privateDir, { recursive: true, force: true })
  if (db) await db.end()
  if (created) await admin.query('DROP DATABASE "' + database + '"')
  await admin.end()
}
