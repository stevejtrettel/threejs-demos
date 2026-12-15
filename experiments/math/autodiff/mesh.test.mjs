import test from 'node:test'
import assert from 'node:assert/strict'
import { sphere, torus } from '../../../demos/ddg/mesh.ts'
import { valueAndGradient, emitElementSum, prepare, space, formula } from 'kit/math/functions'
import { triangleArea, wholeArea, assembleArea } from './mesh-energy.ts'
import { check, cotangent, deform, compileJS, handwritten } from './mesh-checks.mjs'

const compiled = await compileJS(valueAndGradient(triangleArea()))
for (const [name, mesh] of [
  ['sphere', sphere(4)],
  ['torus', torus(18)],
]) {
  test(name + ' gradient agrees with cotangents, rigid translations and uniform scaling', () => {
    const run = assembleArea(compiled, mesh.x.length, mesh.faces).run
    for (const m of [mesh, deform(mesh)]) {
      const ref = cotangent(m)
      check(run, m.x, ref)
      check(handwritten(m.faces), m.x, ref)
    }
  })
}

test('assembled pullback matches whole-graph AD and centered differences', () => {
  const mesh = deform(sphere(1)),
    { x, faces } = mesh
  const run = assembleArea(compiled, x.length, faces).run
  const gradient = new Float64Array(x.length),
    area = run(x, gradient)
  const whole = prepare(valueAndGradient(wholeArea(x.length, faces)))
  const result = new Float64Array(x.length + 1)
  whole(x, result)
  assert.ok(Math.abs(area - result[0]) < 1e-12)
  assert.ok(gradient.every((g, i) => Math.abs(g - result[1 + i]) < 1e-12))
  const v = x.map((_, i) => Math.sin(i * 1.37))
  const rate = gradient.reduce((s, g, i) => s + g * v[i], 0)
  const shifted = (h) => cotangent({ x: x.map((p, i) => p + h * v[i]), faces }).area
  const errors = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7].map((h) =>
    Math.abs(rate - (shifted(h) - shifted(-h)) / (2 * h)),
  )
  assert.ok(Math.min(...errors) < 1e-8)
})

test('degeneracy, invalid connectivity and aliased output fail visibly', () => {
  const faces = new Uint32Array([0, 1, 2])
  const run = assembleArea(compiled, 9, faces).run
  const x = new Float64Array(9)
  assert.throws(() => run(x, x), RangeError)
  assert.throws(() => run(x, x.slice()), RangeError)
  assert.throws(() => assembleArea(compiled, 6, faces), RangeError)
})

const compileSum = async (f, width) =>
  (await import('data:text/javascript,' + encodeURIComponent(emitElementSum(f, width)))).default

test('fused pullback handles varied topology and rejects singular faces', async () => {
  const prepare = await compileSum(triangleArea(), 3)
  for (const mesh of [deform(torus(16)), deform(sphere(3))]) {
    const run = prepare(mesh.x.length, mesh.faces)
    check(run, mesh.x, cotangent(mesh))
    assert.throws(() => run(mesh.x, mesh.x), RangeError)
  }
  assert.throws(() => prepare(9, Uint32Array.of(0, 1, 3)), RangeError)
  const triangle = prepare(9, Uint32Array.of(0, 1, 2))
  assert.throws(() => triangle(new Float64Array(9), new Float64Array(9)), RangeError)
})

test('same element reduction works on scalar edges with a shared vertex', async () => {
  const edge = formula(space('endpoints', 2), space('energy', 1), (a, b) => [a.sub(b).square().mul(0.5)])
  const run = (await compileSum(edge, 1))(3, Uint32Array.of(0, 1, 1, 2))
  const g = new Float64Array(3)
  assert.equal(run(Float64Array.of(1, 3, 6), g), 6.5)
  assert.deepEqual([...g], [-2, -1, 3])
  assert.throws(() => emitElementSum(edge, 3), RangeError)
})
