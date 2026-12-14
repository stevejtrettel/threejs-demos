// Portable mathematics must work without browser globals, Node APIs or another checkout.
import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = realpathSync(fileURLToPath(new URL('../kit/math', import.meta.url)))
for (const file of readdirSync(root, { recursive: true })) {
  if (!file.endsWith('.ts')) continue
  const path = resolve(root, file)
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)

  function visit(node) {
    let specifier
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      specifier = node.arguments[0]
    } else if (ts.isImportTypeNode(node)) {
      specifier = node.argument.literal
    }
    if (specifier) {
      const name = specifier.text
      if (!ts.isStringLiteralLike(specifier) || !/^\.\.?\//.test(name) || !name.endsWith('.ts') ||
          !realpathSync(resolve(dirname(path), name)).startsWith(root + sep)) {
        throw new Error(`${file} has a nonportable import: ${specifier.getText(source)}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}
