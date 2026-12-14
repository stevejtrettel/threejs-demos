import test from 'node:test'
import assert from 'node:assert/strict'
import { level } from './quartic-reference.mjs'
import { quartic, critical } from '../../demos/singular-surfaces/quartic.ts'
import { sampled, survey, tangentCone } from '../../demos/singular-surfaces/implicit.ts'
import { reconstruct, spherePair } from '../../demos/singular-surfaces/links.ts'
import { image, lift, path } from '../../demos/singular-surfaces/maps.ts'
import { topology } from '../../demos/atlas/mesh.ts'
import { add, distance, dot } from '../../demos/intersection/trace.ts'

test('numerical stationary points and Hessians match the independent quartic count', () => {
  const roots = survey(quartic, 2)
  assert.equal(roots.length, 27)
  for (let a = 0; a <= 3; a++)
    for (const p of critical(a)) {
      const root = roots.find((r) => distance(r.p, p) < 1e-8)
      assert.ok(root && Math.abs(root.value - a) < 1e-10)
      root.hessian.forEach((row, i) =>
        row.forEach((x, j) => assert.ok(Math.abs(x - (i === j ? 12 * p[i] ** 2 - 4 : 0)) < 1e-7)),
      )
    }
})
test('tetrahedra match independent simplex patches at and between critical levels', () => {
  const extract = sampled(quartic, 2, 32)
  for (const a of [0.5, 1, 1.5, 2, 2.5, 3, 3.4]) {
    const { points, faces } = extract(a)
    const reference = level(a, 4)
    const actual = topology(points.length, faces)
    assert.deepEqual(actual, topology(reference.points.length, reference.faces))
    assert.equal(actual.pinched, a === 1 ? 12 : a === 2 ? 6 : 0)
    for (const p of points) assert.ok(Math.abs(quartic(p)[0] - a) < 1e-9)
  }
})
test('a shifted ellipsoid away from the grid vertices closes and has one minimum', () => {
  const center = [0.13, -0.24, 0.09]
  const field = (p) => {
    const [x, y, z] = add(p, center, -1)
    return [x * x + 2 * y * y + 3 * z * z, [2 * x, 4 * y, 6 * z]]
  }
  const roots = survey(field, 2)
  assert.equal(roots.length, 1)
  assert.ok(distance(roots[0].p, center) < 1e-8)
  const { points, faces } = sampled(field, 2, 24)(1)
  assert.deepEqual(topology(points.length, faces), {
    components: 1,
    chi: 2,
    open: 0,
    bad: 0,
    pinched: 0,
    unused: 0,
  })
})
test('sphere search counts regular, conical and isolated quartic links; reconstructs each branch', () => {
  for (const [p, count] of [
    [[Math.SQRT2, 1, 1], 1],
    [[0, 1, 1], 2],
    [[1, 0, 0], 2],
    [[0, 0, 0], 0],
    [[1, 1, 1], 0],
  ]) {
    for (const r of [0.08, 0.32, 0.48])
      for (const fill of [false, true]) {
        const { loops, points, faces, radii, stopped, failures } = reconstruct(quartic, p, r, fill)
        assert.equal(failures + stopped, 0)
        assert.equal(loops.length, count)
        const report = topology(points.length, faces)
        assert.equal(report.open, loops.flat().length * (fill ? 1 : 2))
        assert.equal(report.bad, 0)
        if (count) assert.equal(report.components, fill ? 1 : count)
        points.forEach((q, i) => {
          for (const f of spherePair(quartic, p, radii[i])) assert.ok(Math.abs(f(q)[0]) < 1e-8)
        })
      }
  }
})
test('local continuation handles an oblique cone away from the origin', () => {
  const u = [2 / 3, 1 / 3, 2 / 3],
    center = [0.17, 0.33, -0.2]
  const field = (p) => {
    const d = add(p, center, -1),
      t = dot(d, u)
    return [dot(d, d) - 2 * t * t, add(d, u, -2 * t).map((x) => x * 2)]
  }
  const { loops, points, stopped, failures } = reconstruct(field, center, 0.28, true)
  assert.equal(loops.length, 2)
  assert.equal(stopped + failures, 0)
  assert.ok(dot(loops[0][0], u) * dot(loops[1][0], u) < 0)
  for (const p of points) assert.ok(Math.abs(field(add(p, center))[0]) < 1e-8)
})
test('two distinct lifted visits agree downstairs on both models', () => {
  for (const umbrella of [false, true]) {
    const visits = [0, 0.5].map((t) => path(umbrella, t))
    assert.ok(distance(...visits.map((q) => lift(umbrella, ...q))) > 1)
    assert.ok(distance(...visits.map((q) => image(umbrella, ...q))) < 1e-12)
    for (let i = 0; i < 100; i++) {
      const [x, y, z] = image(umbrella, ...path(umbrella, i / 100))
      assert.ok(Math.abs(umbrella ? x * x - y * y * z : x * x + y * y - z * z) < 1e-12)
    }
  }
})
test('the numerical tangent cone is scale invariant and approximates the shrinking links', () => {
  const roots = survey(quartic, 2)
  for (const a of [1, 2]) {
    const root = roots.find((q) => Math.abs(q.value - a) < 1e-8)
    const cone = tangentCone(root)
    const errors = [0.32, 0.08].map((r) => {
      const { loops, failures, stopped } = reconstruct(cone, root.p, r, true)
      assert.equal(loops.length, 2)
      assert.equal(failures + stopped, 0)
      const actual = spherePair(quartic, root.p, r)[0]
      return Math.max(...loops.flat().map((p) => Math.abs(actual(p)[0]) / r ** 2))
    })
    assert.ok(errors[1] < 0.4 * errors[0])
  }
})
