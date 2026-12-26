// Format the kit, its tests and the demos that use it: `npm run format`.
// With --check, only report what is not formatted.
import { spawnSync } from 'node:child_process'
import { kitFiles, root } from './kit-files.mjs'

const mode = process.argv.includes('--check') ? '--check' : '--write'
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
