import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

/** Run some top-level declarations of a demo without its page.
 * The older demos keep their mathematics in main.ts, beside the drawing. Each
 * name is a function, class, interface or constant that starts a line there.
 * `scope` supplies anything those declarations use from elsewhere. */
export function fromDemo(demo, names, scope = {}) {
  const lines = readFileSync(new URL(`../../demos/${demo}/main.ts`, import.meta.url), 'utf8').split(
    '\n',
  )
  const source = names.map(name => {
    const declaration = new RegExp(`^(function|class|interface|const|let) ${name}\\b`)
    const start = lines.findIndex(line => declaration.test(line))
    if (start < 0) throw new Error(`${demo} has no declaration ${name}`)
    // A one-line constant ends where it starts. Anything else ends at the
    // next closing bracket alone in the first column.
    const oneLine = /^(const|let) .*[^{[(]$/.test(lines[start])
    const end = oneLine
      ? start
      : lines.findIndex((line, i) => i > start && /^[}\])]+;?$/.test(line))
    return lines.slice(start, end + 1).join('\n')
  })
  const code = stripTypeScriptTypes(source.join('\n'))
  const values = names.filter(name => !source[names.indexOf(name)].startsWith('interface'))
  return new Function(...Object.keys(scope), `${code}\nreturn { ${values.join(', ')} }`)(
    ...Object.values(scope),
  )
}
