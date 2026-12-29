import { readFileSync, readdirSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import ts from 'typescript'

// Include type-only edges that runtime/bundler checks normally erase.
const modules = new Set(readdirSync('src', { recursive: true })
  .filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts'))
  .map(file => resolve('src', file)))
const visited = new Set(), stack = []
const label = file => relative('src', file).replaceAll('\\', '/')

function visit(file) {
  const cycle = stack.indexOf(file)
  if (cycle !== -1) throw Error('Import cycle: ' + [...stack.slice(cycle), file].map(label).join(' → '))
  if (visited.has(file)) return
  stack.push(file)
  const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'))
  for (const { fileName } of importedFiles) {
    if (!fileName.startsWith('.')) continue
    const base = resolve(dirname(file), fileName)
    const target = [base, base + '.ts', resolve(base, 'index.ts')].find(path => modules.has(path))
    if (target) visit(target)
  }
  stack.pop()
  visited.add(file)
}

for (const file of modules) visit(file)
console.log('No import cycles in ' + visited.size + ' production modules (including types).')
