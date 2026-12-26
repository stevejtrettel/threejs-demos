// The code maintained together with the kit: the kit, its tests, and every demo
// that draws or calculates with it. Older demos are an archive and are left alone.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('..', import.meta.url))

const shared = ['page', 'studies', 'equations', 'implicit']
const usesKit =
  /(from|import)\s*\(?['"](kit\/|(\.\.\/)+kit\/|(\.\.\/)+_shared\/(page|studies|equations|implicit)\/)/

function sources(folder) {
  return readdirSync(join(root, folder), { recursive: true })
    .map(file => join(folder, file))
    .filter(file => /\.(ts|mjs)$/.test(file) && !file.includes('node_modules'))
}

/** Folders of demos that use the kit, found by their imports. */
export function kitDemos() {
  return readdirSync(join(root, 'demos'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== '_shared')
    .map(entry => join('demos', entry.name))
    .filter(folder =>
      sources(folder).some(file => usesKit.test(readFileSync(join(root, file), 'utf8'))),
    )
}

export function kitFiles() {
  const folders = ['kit', 'test', ...shared.map(name => join('demos/_shared', name)), ...kitDemos()]
  return folders.flatMap(sources)
}
