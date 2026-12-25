import test from 'node:test'
import assert from 'node:assert/strict'
import { kernels, closedSurface, backwardEulerHeat as closedHeat } from 'kit/math/discrete'
import { prepare, solve, requireComplete } from 'kit/math/problems'
import { triangleMesh } from 'kit/mesh-fields'
import { harmonic } from '../../../demos/harmonic-map/model.ts'
import { distance as oldDistance } from '../../../demos/ddg/fields.ts'
import { example } from '../../../demos/half-edge/examples.ts'
import { adjacency, distances } from '../../../demos/half-edge/operators.ts'
import { Topology } from '../../../demos/half-edge/topology.ts'
import { sphere, torus, hemisphere } from '../common/shapes.ts'
import * as A from '../a/index.ts'
import { assembly } from '../a/metric.ts'
import * as B from '../b/index.ts'

const { assemble, dot, relative } = kernels
const wave = n => Float64Array.from({ length: n }, (_, i) => Math.sin(13 * i))
const skew = mesh => ({ ...mesh, x: mesh.x.map((v, i) => i % 3 ? v : 4 * v) })

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}

test('both designs assemble the same Laplacian as the kit on closed surfaces', () => {
  for (const { x, faces } of [sphere(2), torus(12), skew(sphere(2))]) {
    const S = assemble({ x, faces })
    const a = assembly(A.meshMetric(triangleMesh({ x, faces })))
    const H = B.halfedges(S.n, faces)
    const { weights, mass } = B.cotangentWeights(H, B.edgeLengths(H, x))
    const K = B.laplacian(H, weights)
    const u = wave(S.n)
    const expected = new Float64Array(S.n), actual = new Float64Array(S.n)
    S.stiffness(u, expected)
    for (const design of [{ mass, ...K }, a]) {
      design.stiffness(u, actual)
      assert.ok(relative(actual, expected) < 1e-12)
      assert.ok(relative(design.mass, S.mass) < 1e-12)
      assert.ok(relative(design.diagonal, S.diagonal) < 1e-12)
    }
    assert.ok(relative(a.adjoint(a.gradient(u)), expected) < 1e-12)
    assert.ok(relative(a.mixed, S.mixed) < 1e-12)
    near(a.defect.reduce((s, d) => s + d, 0), 2 * Math.PI * S.chi, 1e-10)
  }
})

test('both designs match the half-edge study on surfaces with boundary', () => {
  for (const shape of [0, 3]) {
    const { x, faces } = example(shape)
    const n = x.length / 3
    const m = new Topology(n, faces)
    const reference = adjacency(m).metric(distances(m, x))
    const a = assembly(A.meshMetric(triangleMesh({ x, faces })))
    const H = B.halfedges(n, faces)
    const b = B.cotangentWeights(H, B.edgeLengths(H, x))
    for (const design of [a, b]) {
      assert.ok(relative(design.mass, reference.mass) < 1e-12)
      assert.ok(relative(design.weights, reference.weights) < 1e-12)
    }
    const u = wave(n), Ku = new Float64Array(n)
    a.stiffness(u, Ku)
    assert.ok(relative(a.adjoint(a.gradient(u)), Ku) < 1e-12)
  }
})

test('curvature of the unit sphere is one', () => {
  const mesh = sphere(4)
  const a = A.curvature(A.meshMetric(triangleMesh(mesh)))
  const b = B.curvature(assemble(mesh))
  for (const mean of [a.mean.coefficients(), b.mean]) assert.ok(mean.every(H => Math.abs(H - 1) < 1e-5))
  for (const gaussian of [a.gaussian.coefficients(), b.gaussian]) assert.ok(gaussian.every(K => Math.abs(K - 1) < 0.0015))
  assert.throws(() => A.curvature(A.meshMetric(triangleMesh(hemisphere(3)))), /without boundary/)
})

test('heat matches the kit, conserves its integral and has the published errors', () => {
  // Spatial RMS errors from docs/library/sphere-heat.md.
  for (const [level, published] of [[1, 1.82e-3], [2, 3.70e-4], [3, 8.17e-5], [4, 1.95e-5]]) {
    const mesh = triangleMesh(sphere(level)), g = A.meshMetric(mesh)
    const S = closedSurface(sphere(level))
    const initial = A.sample(mesh, x => x)
    const u = requireComplete(solve({ initial, steps: 16 }, prepare(g, A.backwardEulerHeat({ dt: 0.025 }))))
    const v = requireComplete(solve({ initial: S.sample(x => x), steps: 16 }, prepare(S, closedHeat({ dt: 0.025 }))))
    assert.ok(relative(u.coefficients(), v.coefficients()) < 1e-10)
    near(g.integral(u), g.integral(initial), 1e-12)
    const exact = 1.05 ** -16
    const difference = mesh.field(u.coefficients().map((value, i) => value - exact * initial.at(i)))
    near(Math.sqrt(g.inner(difference, difference) / g.area) / published, 1, 0.003)
  }
})

test('heat on a surface with boundary keeps its integral', () => {
  const mesh = triangleMesh(hemisphere(12)), g = A.meshMetric(mesh)
  const initial = A.sample(mesh, (x, y, z) => 1 + x + z)
  const u = requireComplete(solve({ initial, steps: 8 }, prepare(g, A.backwardEulerHeat({ dt: 0.05 }))))
  near(g.integral(u), g.integral(initial), 1e-11)
  assert.ok(g.inner(u, u) < g.inner(initial, initial))
})

test('distance on the sphere has the published errors', () => {
  // RMS great circle errors in radians from docs/library/ddg.md.
  for (const [level, published] of [[1, 0.0989], [2, 0.0448], [3, 0.0219], [4, 0.0116], [5, 0.00687]]) {
    const { x, faces } = sphere(level), n = x.length / 3
    const a = requireComplete(A.distance(A.meshMetric(triangleMesh({ x, faces })), 0)).coefficients()
    const S = assemble({ x, faces })
    const b = requireComplete(B.heatDistance(S, 0))
    assert.ok(relative(a, b) < 1e-6)
    if (level < 4) assert.ok(relative(b, oldDistance(S, 0).u) < 1e-6)
    let squares = 0
    for (let i = 0; i < n; i++) {
      const c = x[0] * x[3 * i] + x[1] * x[3 * i + 1] + x[2] * x[3 * i + 2]
      squares += (a[i] - Math.acos(Math.max(-1, Math.min(1, c)))) ** 2
    }
    near(Math.sqrt(squares / n) / published, 1, 0.01)
  }
})

test('the harmonic chart matches the study and approaches stereographic projection', () => {
  // Maximum vertex errors from docs/library/harmonic-map.md.
  for (const [rings, published] of [[8, 1.00e-3], [16, 2.55e-4], [32, 6.40e-5]]) {
    const { x, faces } = hemisphere(rings), n = x.length / 3
    const mesh = triangleMesh({ x, faces }), g = A.meshMetric(mesh)
    const H = B.halfedges(n, faces)
    const K = B.laplacian(H, B.cotangentWeights(H, B.edgeLengths(H, x)).weights)
    const reference = harmonic({ x, faces })
    const charts = [0, 1].map(axis => {
      const rim = Float64Array.from({ length: n }, (_, i) => x[3 * i + axis])
      const a = requireComplete(A.harmonicExtension(g, mesh.field(rim))).coefficients()
      const b = requireComplete(B.extendHarmonically(K, i => B.onBoundary(H, i), rim))
      assert.ok(relative(a, b) < 1e-9)
      assert.ok(relative(a, axis ? reference.v : reference.u) < 1e-8)
      return a
    })
    let gap = 0
    for (let i = 0; i < n; i++) {
      const height = 1 + x[3 * i + 2]
      gap = Math.max(gap, Math.hypot(charts[0][i] - x[3 * i] / height, charts[1][i] - x[3 * i + 1] / height))
    }
    near(gap / published, 1, 0.01)
  }
})

test('fields from another mesh and unfinished solves are refused', () => {
  const g = A.meshMetric(triangleMesh(sphere(1)))
  const other = A.sample(triangleMesh(sphere(1)), x => x)
  assert.throws(() => g.integral(other), /another mesh/)
  assert.throws(() => A.harmonicExtension(g, A.sample(g.mesh, x => x)), /at least one/)
  const rushed = prepare(g, A.backwardEulerHeat({ dt: 0.1, maxIterations: 1 }))
  const run = solve({ initial: A.sample(g.mesh, (x, y, z) => 1 + x + y * z), steps: 2 }, rushed)
  assert.equal(run.kind, 'failed')
  assert.equal(run.report.completed, 0)
  assert.throws(() => A.meshMetric(triangleMesh({ x: new Float64Array([0, 0, 0, 1, 0, 0, 2, 0, 0]), faces: new Uint32Array([0, 1, 2]) })), /Degenerate/)
})
