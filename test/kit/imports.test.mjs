import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { checkKitImports } from '../../scripts/check-kit-imports.mjs'

function fixture(t) {
  const kit = mkdtempSync(join(tmpdir(), 'kit-imports-'))
  t.after(() => rmSync(kit, { recursive:true, force:true }))
  function write(file, source) {
    const path = join(kit, file)
    mkdirSync(dirname(path), { recursive:true })
    writeFileSync(path, source)
  }
  write('package.json', JSON.stringify({exports:{
    './paths':'./paths/index.ts', './mesh-fields':'./mesh-fields/index.ts',
  }}))
  write('math/domain.ts', 'export type Pair = [number,number]')
  write('math/sampling.ts', "import type { Pair } from './domain.ts'")
  write('math/discrete/solver.ts', "import '../sampling.ts'")
  write('paths/index.ts', "export * from './read.ts'")
  write('paths/read.ts', 'export const version = 1')
  write('mesh-fields/index.ts', 'export const version = 1')
  write('interactive/index.ts', 'export {}')
  write('geometry/grid.ts', "import '../math/sampling.ts'")
  write('geometry/index.ts', "export * from './grid.ts'; import 'kit/mesh-fields'; import('kit/paths')")
  write('figure/index.ts', "import type {} from 'kit/paths'")
  return { kit, write, check:() => checkKitImports(kit) }
}

test('portable imports allow local modules and the declared geometry dependencies', t => {
  const {check} = fixture(t)
  check()
})

test('source checks reject forbidden dependencies even in nested, type-only or unused code', t => {
  const {write,check} = fixture(t)
  for (const [file,source] of [
    ['geometry/drawing.ts', "import 'three-study/webgpu'"],
    ['geometry/solver.ts', "export * from '../math/discrete/solver.ts'"],
    ['mesh-fields/nested/load.ts', "import '../../math/discrete/solver.ts'"],
    ['mesh-fields/reader.ts', "import type { VertexField } from 'kit/math/discrete'"],
    ['math/sampling.ts', "export * from './discrete/solver.ts'"],
    ['math/other.ts', "import 'kit/paths'"],
    ['paths/loader.ts', "type Data = import('node:fs').Stats"],
    ['paths/hidden.ts', 'const load = name => import(name)'],
    ['figure/solver.ts', "import 'kit/math'"],
    ['figure/lit.ts', "import 'three'"],
    ['figure/mesh.ts', "import 'kit/mesh-fields'"],
    ['interactive/clock.ts', "import('node:timers')"],
    ['interactive/helper.ts', "import fs = require('node:fs')"],
    ['interactive/require.ts', "require('three')"],
  ]) {
    write(file, '\n' + source)
    assert.throws(check, error => error.message.startsWith('kit/'+file+':2:') &&
      error.message.includes('nonportable import'), source)
    write(file, 'export {}')
  }
  write('paths/directive.ts', '/// <reference lib="dom" />')
  assert.throws(check, /paths\/directive.ts.*triple-slash/)
})

test('geometry cannot follow a reader package export redirected to a solver', t => {
  const {write,check} = fixture(t)
  write('package.json', JSON.stringify({exports:{
    './paths':'./math/discrete/solver.ts', './mesh-fields':'./mesh-fields/index.ts',
  }}))
  assert.throws(check, /geometry\/index.ts.*kit\/paths/)
})

test('relative imports cannot escape a portable root through a directory link', {skip:process.platform==='win32'}, t => {
  const {kit,write,check} = fixture(t)
  symlinkSync(join(kit,'math/discrete'),join(kit,'paths/linked'),'dir')
  write('paths/index.ts', "import './linked/solver.ts'")
  assert.throws(check, /paths\/index.ts.*linked\/solver.ts/)
})
