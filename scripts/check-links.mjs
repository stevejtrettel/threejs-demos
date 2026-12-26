// Check that every relative link in the kit's guides leads somewhere, headings included.
import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, normalize } from 'node:path'
import { root } from './kit-files.mjs'

const guides = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'kit', 'README.md'], {
  cwd: root,
  encoding: 'utf8',
})
  .split('\n')
  .filter(file => file.endsWith('.md') && existsSync(join(root, file)))

/** The name that GitHub gives a heading in a link. */
function anchor(heading) {
  return heading
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\p{L}\p{N}\p{M} _-]/gu, '')
    .replace(/ /g, '-')
}
const withoutCode = text => text.replace(/^```.*?^```/gms, '').replace(/`[^`\n]*`/g, '')
function headings(file) {
  const text = withoutCode(readFileSync(join(root, file), 'utf8'))
  return [
    ...[...text.matchAll(/^#+ (.*)$/gm)].map(m => anchor(m[1].trim())),
    ...[...text.matchAll(/<a id="([^"]+)">/g)].map(m => m[1]),
  ]
}

const broken = []
for (const guide of guides) {
  const text = withoutCode(readFileSync(join(root, guide), 'utf8'))
  for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/.test(link) || !/[./#]/.test(link)) continue
    const [path, heading] = link.split('#')
    const target = path ? normalize(join(dirname(guide), decodeURI(path))) : guide
    if (!existsSync(join(root, target))) broken.push(`${guide}: ${link}`)
    else if (heading && target.endsWith('.md') && !headings(target).includes(heading))
      broken.push(`${guide}: ${link} has no such heading`)
  }
}
if (broken.length) {
  console.error('Broken links:\n' + broken.join('\n'))
  process.exit(1)
}
