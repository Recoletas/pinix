import { MagicString, walk } from 'vue/compiler-sfc'

// Share repeated page literals inside their original ES module. The normal
// minifier then shortens the bindings. Never rewrite script text, user data,
// property names, module specifiers or Vite's unresolved asset references.
const contexts = new Set([
  'VariableDeclarator',
  'ArrayExpression',
  'Property',
  'ConditionalExpression',
  'AssignmentExpression',
  'BinaryExpression',
  'LogicalExpression',
  'CallExpression',
  'NewExpression',
  'ReturnStatement',
  'SwitchCase',
  'ArrowFunctionExpression',
])

export function sharePageText() {
  return {
    name: 'pinix-page-text',
    renderChunk(code, chunk, options) {
      if (!chunk.moduleIds.some((id) => /\/src\/(?:community|services)\//.test(id))) return
      const prefix = '__pinixText'
      if (code.includes(prefix)) return
      const groups = new Map()
      walk(this.parse(code), {
        enter(node, parent, key) {
          if (node.type !== 'Literal' || typeof node.value !== 'string' || node.value.length < 5) return
          if (key === 'key' || !contexts.has(parent.type) || /__vite|!~\{|\.\//i.test(node.value)) return
          if (!groups.has(node.value)) groups.set(node.value, [])
          groups.get(node.value).push(node)
        },
      })
      const source = new MagicString(code)
      const entries = []
      for (const [value, nodes] of groups) {
        // Short, infrequent repeats cost more as named bindings.
        if (nodes.length < 2 || (Buffer.byteLength(value) - 1) * (nodes.length - 1) < 10) continue
        const name = prefix + entries.length
        entries.push(name + '=' + JSON.stringify(value))
        for (const node of nodes) source.overwrite(node.start, node.end, ' ' + name + ' ')
      }
      if (!entries.length) return
      source.prepend('const ' + entries.join(',') + ';')
      return { code: source.toString(), map: options.sourcemap ? source.generateMap({ hires: true }) : null }
    },
  }
}
