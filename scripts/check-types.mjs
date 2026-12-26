// Type-check everything that runs in a browser: drawing, the page, and every demo
// that uses the kit. The mathematics has a stricter check of its own, `tsc -p kit`,
// which knows nothing of browsers.
import { join, relative } from 'node:path'
import ts from 'typescript'
import { kitFiles, root } from './kit-files.mjs'

const { config } = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile)
const { options } = ts.convertCompilerOptionsFromJson(
  { ...config.compilerOptions, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true },
  root,
)
// Tests run in Node, and test/kit/types belongs to `tsc -p kit`.
const files = kitFiles().filter(
  file => /(?<!\.test)\.ts$/.test(file) && !file.startsWith('test/kit/types'),
)

const program = ts.createProgram(
  files.map(file => join(root, file)),
  options,
)
// A demo may still import older code from src/, which was not written to these settings.
const maintained = new Set(files)
const problems = ts
  .getPreEmitDiagnostics(program)
  .filter(({ file }) => !file || maintained.has(relative(root, file.fileName)))

if (problems.length) {
  const host = {
    getCurrentDirectory: () => root,
    getCanonicalFileName: file => file,
    getNewLine: () => '\n',
  }
  console.error(ts.formatDiagnostics(problems, host))
  process.exit(1)
}
