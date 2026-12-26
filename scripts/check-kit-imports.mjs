// Check source edges even when a production bundle would erase them.
import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const roots = ['math', 'mesh', 'mesh-fields', 'paths', 'interactive', 'geometry', 'figure', 'subjects']
// Keep the dependency closure of chart sampling small. Otherwise an import
// from sampling.ts could bring a solver into geometry through a second hop.
const sampling = new Set(['math/domain.ts', 'math/maps.ts', 'math/sampling.ts', 'math/points.ts'])
// What a folder may import from the rest of the kit by its public name.
const readers = {
  geometry: new Set(['kit/paths', 'kit/mesh-fields']),
  // Solvers on a mesh. Reading a saved mesh must never bring them along.
  mesh: new Set(['kit/mesh-fields', 'kit/math', 'kit/math/problems', 'kit/math/discrete']),
  figure: new Set(['kit/paths']),
  // A subject uses the mathematics by its public names. Nothing here may import a subject.
  subjects: new Set(['kit/math', 'kit/math/functions']),
}

export function checkKitImports(directory) {
  const kit = realpathSync(directory)
  const { exports } = JSON.parse(readFileSync(resolve(kit, 'package.json'), 'utf8'))
  const local = path => relative(kit, realpathSync(path)).split(sep).join('/')

  for (const root of roots) {
    const base = resolve(kit, root)
    for (const file of readdirSync(base, { recursive: true })) {
      if (!file.endsWith('.ts')) continue
      const path = resolve(base, file)
      const from = local(path)
      if (!from.startsWith(root + '/')) throw new Error(`${root}/${file} resolves outside its module`)
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)

      function allowed(name) {
        if (readers[root]?.has(name)) {
          const subpath = name.slice('kit/'.length)
          const target = exports['./' + subpath]
          return typeof target === 'string' && local(resolve(kit, target)) === subpath + '/index.ts'
        }
        if (!/^\.\.?\//.test(name) || !name.endsWith('.ts')) return false
        const to = local(resolve(dirname(path), name))
        if (!to.endsWith('.ts')) return false
        if (sampling.has(from)) return sampling.has(to)
        return to.startsWith(root + '/') || (root === 'geometry' && sampling.has(to))
      }

      function fail(node) {
        const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source))
        throw new Error(`kit/${from}:${line+1}:${character+1} has a nonportable import: ${node.getText(source)}`)
      }

      function visit(node) {
        let specifier
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
          specifier = node.moduleSpecifier
        } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          specifier = node.arguments[0]
          if (!specifier) fail(node)
        } else if (ts.isImportTypeNode(node)) {
          if (!ts.isLiteralTypeNode(node.argument)) fail(node)
          specifier = node.argument.literal
        } else if (ts.isExternalModuleReference(node) ||
                   (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require')) {
          fail(node)
        }
        if (specifier && (!ts.isStringLiteralLike(specifier) || !allowed(specifier.text))) fail(specifier)
        ts.forEachChild(node, visit)
      }
      if (source.referencedFiles.length || source.typeReferenceDirectives.length || source.libReferenceDirectives.length)
        throw new Error(`kit/${from} has a nonportable triple-slash reference`)
      visit(source)
    }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkKitImports(fileURLToPath(new URL('../kit', import.meta.url)))
}
