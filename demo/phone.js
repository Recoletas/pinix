import { nextTick } from 'vue'
import { router, ui } from '../src/community/shell/runtime/navigation'
import { data, me } from '../src/community/shell/runtime/scope'
import { refresh } from '../src/community/shell/runtime/session'
import { locationFor } from '../src/community/studio/public/locations'
import { phrases, prompts } from './recording'
import { primary, readPath, exerciseBook, showArchive, restoreTrial } from './reading'

const pages = {
  intro: '/',
  join: '/settings',
  taste: '/',
  models: '/settings',
  import: '/shelf',
  discover: '/',
  read: readPath,
  type: readPath,
  contents: readPath,
  shelf: '/shelf',
  archive: '/world/' + primary + '?tab=档案',
  range: '/world/' + primary + '?tab=档案',
  graph: '/world/' + primary + '?tab=档案#people',
  map: '/world/classic-pass?tab=档案&place=yard#places',
  short: '/',
  fork: '/read/classic-pass/road',
  backup: '/writing',
  relay: '/writing/relay',
}
const buttons = () => Array.from(document.querySelectorAll('button'))
const named = (name) =>
  buttons().find(
    (el) => el.getClientRects().length && (el.getAttribute('aria-label') || el.textContent.trim()) === name,
  )
const find = (target) => (typeof target === 'function' ? target() : named(target))
const css = (selector) => () => document.querySelector(selector)
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function until(test) {
  const start = performance.now()
  while (performance.now() - start < 3800) {
    const result = test()
    if (result) return result
    await delay(45)
  }
  throw Error('页面还没准备好。可在手机里直接操作，或点复位重试。')
}

// Only non-submitting controls are opened. Sending, adopting, exporting,
// signing in and publishing always require the person holding the device.
async function open(target) {
  const node = await until(() => {
    const button = find(target)
    return button && !button.disabled && button
  })
  node.click()
  await nextTick()
}

let draft
async function destination(id, connected) {
  if (id === 'shelf' && !data.value.reactions.some((r) => r.type === 'save' && r.id === primary))
    return '/shelf?tab=浏览记录'
  if (id === 'taste' && connected && me.value) return '/settings'
  if (['archive', 'range', 'graph', 'map'].includes(id)) await showArchive(id === 'map')
  if (['clues', 'study'].includes(id)) return exerciseBook()
  if (pages[id]) return pages[id]
  const { exercise } = await import('./exercise')
  draft = await exercise(['picture', 'comic', 'page'].includes(id))
  if (['desk', 'end', 'note', 'idea'].includes(id))
    return {
      path: '/writing',
      query: { book: draft.bookId, tab: ['note', 'idea'].includes(id) ? 'notes' : 'books' },
    }
  let writingTool
  if (id === 'setting') writingTool = 'world'
  if (['ask', 'tools'].includes(id)) writingTool = 'assistant'
  if (['picture', 'comic', 'page'].includes(id)) writingTool = 'pictures'
  return { path: locationFor(draft), state: { writingTool } }
}

async function prepare(id, connected) {
  if (id === 'join' && !me.value) {
    ui.authMode = 'join'
    ui.panel = 'account'
    if (!connected) {
      const { form } = await until(css('input[autocomplete="nickname"]'))
      for (const field of form.querySelectorAll('input,button:not([aria-label="关闭"])')) field.disabled = true
      form.addEventListener(
        'submit',
        (e) => {
          e.preventDefault()
          e.stopImmediatePropagation()
        },
        { capture: true },
      )
    }
  }
  if (id === 'taste' && !me.value) {
    const menu = document.querySelector('button[aria-label^="更多关于"]')
    if (menu) await open(() => menu)
  }
  if (id === 'trial' || id === 'review') {
    const field = await until(css('[aria-label="章节正文"]'))
    const phrase = phrases[id]
    const start = field.value.indexOf(phrase)
    if (start >= 0) {
      field.focus({ preventScroll: true })
      field.setSelectionRange(start, start + phrase.length)
      field.dispatchEvent(new Event('select'))
      field.revealCaret?.()
      await nextTick()
    }
    await open('助手')
  }
  const single = {
    models: '助手模型',
    type: '阅读设置',
    contents: '目录',
    range: '查看范围',
    short: css('button.tonight'),
    fork: '二创',
    backup: '写作选项',
    study: '整理世界',
    tools: '本次引用',
  }
  if (single[id]) await open(single[id])
  if (id === 'short') {
    const box = await until(css('[aria-label="故事要求"]'))
    // This form opens with a disposable suggestion, never a saved manuscript.
    box.value = prompts.short
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    box.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  if (id === 'review' || id === 'trial') {
    await open('助手操作')
    await open(id === 'review' ? '核对' : () => named('微调') || named('接写'))
  }
  if (id === 'ask' || id === 'trial') {
    const field = document.querySelector('.manuscript-dock textarea')
    // Keep an existing personal draft. Don't turn a rewrite into a continuation.
    if (field && !field.value && (id === 'ask' || named('助手操作')?.textContent.includes('微调'))) {
      field.value = prompts[id]
      field.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()
    }
  }
  if (id === 'comic' || id === 'page') {
    await open('漫画')
    await open(css('.comic-desk .item .book'))
    if (id === 'page') await open('整页')
  }
}

const targets = {
  intro: css('.front .lead a'),
  join: css('[autocomplete="nickname"]'),
  taste: () =>
    named('多看这类') ||
    named('阅读偏好') ||
    document.querySelector('[aria-label="阅读偏好"],[aria-label^="更多关于"]'),
  import: '导入本机书籍',
  discover: '换一批',
  read: css('.reading-bar [aria-label*="书架"]'),
  shelf: css('.shelf-tabs a:last-child'),
  type: '黑体',
  contents: css('.actions button:nth-child(2)'),
  graph: '原句',
  map: '放大',
  range: css('.van-popup .actions button:nth-child(2)'),
  archive: '查看范围',
  short: css('[aria-label="故事要求"]'),
  idea: () => buttons().find((button) => button.textContent.includes('敲对了门')),
  note: '记一句',
  desk: css('.last-line button'),
  edit: css('[aria-label="章节正文"]'),
  ask: '助手操作',
  setting: '新建',
  picture: '漫画',
  comic: '整页',
  end: () => buttons().find((button) => button.textContent.includes('一封退信')),
}

export async function connect(connected) {
  await router.isReady()
  // A neutral route makes Vue run the real editor's async leave guard before a
  // new checkpoint, including when two successive cues open the same chapter.
  router.addRoute({ path: '/tour-cut', component: { render: () => null } })
  async function leave() {
    if (router.currentRoute.value.path !== '/tour-cut' && (await router.replace('/tour-cut')))
      throw Error('本页还在保存，请先处理手机里的提示。')
    ui.panel = ''
    ui.pendingWrite = null
    await restoreTrial()
    await nextTick()
  }
  return {
    leave,
    async show(id) {
      await leave()
      if (!ui.ready) await refresh()
      if (ui.problem) throw Error('本机社区暂时不可用，请切回离线演示。')
      const to = await destination(id, connected)
      await router.replace(to)
      await nextTick()
      await prepare(id, connected)
      return { signedIn: !!me.value }
    },
    async locate(signal) {
      const { locateEvidence } = await import('./lookup')
      return locateEvidence(draft, router, signal)
    },
    target(id) {
      return targets[id] ? find(targets[id]) : null
    },
  }
}
