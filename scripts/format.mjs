// Format the kit, its tests and the demos that use it: `npm run format`.
// With --check, only report what is not formatted.
import { spawnSync } from 'node:child_process'
import { kitFiles, root } from './kit-files.mjs'

const [flag, ...others] = process.argv.slice(2)
if (others.length || (flag && flag !== '--check')) {
  console.error('Usage: node scripts/format.mjs [--check]')
  process.exit(1)
}
const mode = flag ?? '--write'
const args = [
  'prettier',
  mode,
  '--log-level',
  'warn',
  'scripts/{format,kit-files}.mjs',
  ...kitFiles(),
]
const { status } = spawnSync('npx', args, { cwd: root, stdio: 'inherit' })
process.exit(status ?? 1)
