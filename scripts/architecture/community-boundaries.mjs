import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import process from 'node:process'
import { babelParse, parse, walk } from 'vue/compiler-sfc'

const root = resolve(import.meta.dirname, '../..')
const base = 'src/community/'
const domains = new Set(['reading', 'world', 'studio', 'social', 'shell'])
const code = /\.(?:[cm]?[jt]s|vue)$/
const seen = new Set()
const errors = new Set()
const reject = (file, target, why) => errors.add(`${file} → ${target} (${why})`)
function layer(file) {
  // Shared Pinax composables are UI primitives. useStorage is a pure JS storage
  // owner used by the desktop ZIP validator, so check its imports as a service.
  if (file.startsWith('src/composables/') && file !== 'src/composables/useStorage.js') return 'primitive'
  if (!file.startsWith(base)) return 'service'
  const [domain, dir] = file.slice(base.length).split('/')
  if (domain === 'shell' && ['runtime', 'ui'].includes(dir)) return 'primitive'
  return domain
}

function check(from, spec) {
  if (/^(vue($|\/|-)|@vue\/|pinia$|vant$)/.test(spec) && layer(from) === 'service')
    reject(from, spec, 'view dependency in mobile services')
  if (!/^(?:\.|@\/|\/)/.test(spec)) return
  const path = spec.split(/[?#]/)[0]
  const stem = path.startsWith('.')
    ? posix.join(dirname(from), path)
    : path.replace(/^@?\//, path.startsWith('@') ? 'src/' : '')
  if (posix.extname(stem) && !code.test(stem)) return
  const to = ['', '.js', '.mjs', '.vue', '.ts', '/index.js', '/index.mjs']
    .map((s) => stem + s)
    .find((file) => statSync(resolve(root, file), { throwIfNoEntry: false })?.isFile())
  if (!to) return reject(from, spec, 'unresolved')
  const a = layer(from)
  const b = layer(to)
  if (to.startsWith('src/') && !/^src\/(community|platform|services|utils|composables)\//.test(to))
    reject(from, to, 'outside mobile source tree')
  if (b === 'service' && to.endsWith('.vue')) reject(from, to, 'component outside a mobile domain')
  if (a === 'service' && b !== 'service') reject(from, to, 'back edge from a service')
  if (a !== 'shell' && b === 'shell') reject(from, to, 'only shell composes pages')
  if (a === 'primitive' && domains.has(b)) reject(from, to, 'shared shell code must be independent')
  if (a !== b && domains.has(a) && a !== 'shell' && domains.has(b) && !to.startsWith(base + b + '/public/'))
    reject(from, to, 'use the domain public interface')
  visit(to)
}

function visit(file) {
  if (seen.has(file)) return
  seen.add(file)
  const source = readFileSync(resolve(root, file), 'utf8')
  let parts = [source]
  if (file.endsWith('.vue')) {
    const { descriptor } = parse(source, { filename: file })
    parts = [descriptor.script, descriptor.scriptSetup].filter(Boolean).map((block) => {
      if (block.src) check(file, block.src)
      return block.content
    })
  }
  for (const part of parts) {
    walk(babelParse(part, { sourceType: 'module', createImportExpressions: true, plugins: ['typescript'] }), {
      enter(node) {
        if (
          ![
            'ImportDeclaration',
            'ImportExpression',
            'ExportNamedDeclaration',
            'ExportAllDeclaration',
          ].includes(node.type)
        )
          return
        if (!node.source) return
        if (node.source.type !== 'StringLiteral') reject(file, node.type, 'use an explicit import path')
        else check(file, node.source.value)
      },
    })
  }
}

for (const name of readdirSync(resolve(root, base), { recursive: true })) {
  if (!code.test(name)) continue
  const file = base + name.replaceAll('\\', '/')
  if (!domains.has(file.split('/')[2]) || file.split('/').length < 4) reject(file, base, 'missing domain')
  visit(file)
}
console.log(`Mobile boundaries: ${seen.size} modules, ${errors.size} violations`)
for (const message of errors) console.error(message)
if (errors.size) process.exitCode = 1
