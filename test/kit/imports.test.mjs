import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { checkKitImports } from '../../scripts/check-kit-imports.mjs'

const entries = {
  './paths': './paths/index.ts',
  './mesh-fields': './mesh-fields/index.ts',
  './mesh': './mesh/index.ts',
  './three': './three/index.ts',
  './math': './math/index.ts',
  './math/discrete': './math/discrete/index.ts',
  './math/lie': './math/lie/index.ts',
  './math/problems': './math/problems/index.ts',
}

function fixture(t) {
  const kit = mkdtempSync(join(tmpdir(), 'kit-imports-'))
  t.after(() => rmSync(kit, { recursive: true, force: true }))
  function write(file, source) {
    const path = join(kit, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, source)
  }
  write('package.json', JSON.stringify({ exports: entries }))
  for (const entry of ['math', 'math/discrete', 'math/lie', 'math/problems'])
    write(entry + '/index.ts', 'export {}')
  write('mesh/metric.ts', "import 'kit/math/discrete'; import type {} from 'kit/mesh-fields'")
  write(
    'mesh/index.ts',
    "export * from './metric.ts'; import 'kit/math'; import 'kit/math/problems'",
  )
  write('math/domain.ts', 'export type Pair = [number,number]')
  write('math/sampling.ts', "import type { Pair } from './domain.ts'")
  write('math/discrete/solver.ts', "import '../sampling.ts'")
  write('paths/index.ts', "export * from './read.ts'")
  write('paths/read.ts', 'export const version = 1')
  write('mesh-fields/index.ts', 'export const version = 1')
  write('interactive/index.ts', 'export {}')
  write('geometry/grid.ts', "import '../math/sampling.ts'")
  write(
    'geometry/index.ts',
    "export * from './grid.ts'; import 'kit/mesh-fields'; import('kit/paths')",
  )
  write('figure/index.ts', "import type {} from 'kit/paths'")
  write('subjects/bodies/index.ts', "import 'kit/math'")
  return { kit, write, check: () => checkKitImports(kit) }
}

test('portable imports allow local modules and the declared dependencies', t => {
  const { check } = fixture(t)
  check()
})

test('source checks reject forbidden dependencies even in nested, type-only or unused code', t => {
  const { write, check } = fixture(t)
  for (const [file, source] of [
    ['geometry/drawing.ts', "import 'three-study/webgpu'"],
    ['geometry/solver.ts', "export * from '../math/discrete/solver.ts'"],
    ['mesh-fields/nested/load.ts', "import '../../math/discrete/solver.ts'"],
    ['mesh-fields/reader.ts', "import type { Vector } from 'kit/math/discrete'"],
    ['mesh-fields/solve.ts', "import 'kit/mesh'"],
    ['mesh-fields/metric.ts', "import type { MeshMetric } from '../mesh/metric.ts'"],
    ['math/surface.ts', "import 'kit/mesh'"],
    ['math/fields.ts', "import type { MeshField } from 'kit/mesh-fields'"],
    ['geometry/heat.ts', "import 'kit/mesh'"],
    ['mesh/deep.ts', "import '../math/discrete/solver.ts'"],
    ['mesh/group.ts', "import 'kit/math/lie'"],
    ['mesh/drawing.ts', "import 'kit/three'"],
    ['math/sampling.ts', "export * from './discrete/solver.ts'"],
    ['math/other.ts', "import 'kit/paths'"],
    ['paths/loader.ts', "type Data = import('node:fs').Stats"],
    ['paths/hidden.ts', 'const load = name => import(name)'],
    ['figure/solver.ts', "import 'kit/math'"],
    ['figure/lit.ts', "import 'three'"],
    ['figure/mesh.ts', "import 'kit/mesh-fields'"],
    ['math/bodies.ts', "import 'kit/subjects/bodies'"],
    ['subjects/drawing.ts', "import 'kit/three'"],
    ['subjects/deep.ts', "import '../math/domain.ts'"],
    ['interactive/clock.ts', "import('node:timers')"],
    ['interactive/helper.ts', "import fs = require('node:fs')"],
    ['interactive/require.ts', "require('three')"],
  ]) {
    write(file, '\n' + source)
    assert.throws(
      check,
      error =>
        error.message.startsWith('kit/' + file + ':2:') &&
        error.message.includes('nonportable import'),
      source,
    )
    write(file, 'export {}')
  }
  write('paths/directive.ts', '/// <reference lib="dom" />')
  assert.throws(check, /paths\/directive.ts.*triple-slash/)
})

test('geometry cannot follow a reader package export redirected to a solver', t => {
  const { write, check } = fixture(t)
  write(
    'package.json',
    JSON.stringify({ exports: { ...entries, './paths': './math/discrete/solver.ts' } }),
  )
  assert.throws(check, /geometry\/index.ts.*kit\/paths/)
})

test(
  'relative imports cannot escape a portable root through a directory link',
  { skip: process.platform === 'win32' },
  t => {
    const { kit, write, check } = fixture(t)
    symlinkSync(join(kit, 'math/discrete'), join(kit, 'paths/linked'), 'dir')
    write('paths/index.ts', "import './linked/solver.ts'")
    assert.throws(check, /paths\/index.ts.*linked\/solver.ts/)
  },
)
