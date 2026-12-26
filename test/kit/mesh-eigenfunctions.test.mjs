import test from 'node:test'
import assert from 'node:assert/strict'
import { kernels } from 'kit/math/discrete'
import { requireComplete } from 'kit/math/problems'
import { besselZero } from 'kit/math/special'
import { connectivity, eigenfunctions, meshMetric, sample } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { assemble, sphere, torus } from '../../demos/ddg/mesh.ts'
import { disk } from '../../demos/harmonic-map/model.ts'

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}
const lowest = (mesh, options) =>
  requireComplete(eigenfunctions(meshMetric(triangleMesh(mesh)), options))
const values = (mesh, options) => lowest(mesh, options).map(m => m.eigenvalue)

/** The torus ℝ²/ℤ² on an n by n grid, folded flat into a square. Triangles
 * overlap in space but keep their shapes, so the metric is exactly flat. */
function foldedTorus(n) {
  const fold = i => Math.min(i, n - i) / n
  const x = [],
    faces = []
  const id = (i, j) => (j % n) * n + (i % n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      x.push(fold(i), fold(j), 0)
      faces.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1))
    }
  }
  return { x: Float64Array.from(x), faces: Uint32Array.from(faces) }
}

test('a flat torus has exactly the eigenvalues of the five-point stencil', () => {
  const n = 16
  const side = k => 4 * n * n * Math.sin((Math.PI * k) / n) ** 2
  const expected = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) expected.push(side(i) + side(j))
  expected.sort((a, b) => a - b)
  // Multiplicities 4, 4, 4 and 8, after the constant.
  values(foldedTorus(n), { count: 20 }).forEach((v, k) => near(v / expected[k + 1], 1, 1e-10))
  near(expected[1] / (4 * Math.PI ** 2), 1, 0.02)
})

test('the sphere has eigenvalues l(l+1), each 2l+1 times, at second order', () => {
  const exact = [1, 2, 3].flatMap(l => Array(2 * l + 1).fill(l * (l + 1)))
  const worst = level =>
    Math.max(...values(sphere(level), { count: 15 }).map((v, k) => Math.abs(v / exact[k] - 1)))
  const [coarse, fine] = [worst(2), worst(3)]
  assert.ok(fine < 0.02 && fine < 0.3 * coarse)
})

test('functions for a repeated eigenvalue span the spherical harmonics', () => {
  const g = meshMetric(triangleMesh(sphere(3)))
  const modes = requireComplete(eigenfunctions(g, { count: 8 }))
  const size = u => g.inner(u, u)
  for (const [f, from, to] of [
    [x => x, 0, 3],
    [(x, y, z) => x + 2 * y - z, 0, 3],
    [(x, y) => x * y, 3, 8],
    [(x, y, z) => 3 * z * z - x * x - y * y - z * z, 3, 8],
  ]) {
    const u = sample(g.mesh, f)
    const caught = modes.slice(from, to).reduce((sum, m) => sum + g.inner(m.field, u) ** 2, 0)
    near(caught / size(u), 1, 1e-4)
  }
})

test('a disk held at its rim has the squared zeros of Bessel functions', () => {
  const exact = [
    [0, 1],
    [1, 1],
    [1, 1],
    [2, 1],
    [2, 1],
    [0, 2],
  ].map(([n, k]) => besselZero(n, k) ** 2)
  const worst = rings =>
    Math.max(
      ...values(disk('plane', rings), { count: 6, boundary: 'zero' }).map((v, k) =>
        Math.abs(v / exact[k] - 1),
      ),
    )
  const [coarse, fine] = [worst(12), worst(24)]
  assert.ok(fine < 0.006 && fine < 0.3 * coarse)
})

test('a free disk has the squared zeros of the derivatives of Bessel functions', () => {
  // j'₁₁, j'₂₁, j'₀₂ and j'₃₁, from Abramowitz and Stegun, table 9.5.
  const exact = [1.84118, 1.84118, 3.05424, 3.05424, 3.83171, 4.20119, 4.20119].map(z => z ** 2)
  values(disk('plane', 24), { count: 7 }).forEach((v, k) => near(v / exact[k], 1, 0.01))
})

test('functions solve the equation, are orthonormal and miss the constants', () => {
  for (const [mesh, boundary] of [
    [torus(12), 'free'],
    [disk('waves', 10), 'free'],
    [disk('waves', 10), 'zero'],
  ]) {
    const g = meshMetric(triangleMesh(mesh)),
      C = connectivity(g.mesh)
    const modes = requireComplete(eigenfunctions(g, { count: 6, boundary }))
    const one = sample(g.mesh, () => 1)
    modes.forEach(({ eigenvalue, field }, i) => {
      modes.forEach((other, j) => near(g.inner(field, other.field), Number(i === j), 1e-10))
      if (boundary === 'free') near(g.inner(field, one), 0, 1e-9)
      else for (let v = 0; v < C.vertices; v++) if (C.onBoundary(v)) assert.equal(field.at(v), 0)
      // The weak equation, tested with functions the solver never saw.
      const test = sample(g.mesh, (x, y, z) => Math.sin(3 * x + i) + y * z)
      const v = g.mesh.field(
        test.coefficients().map((a, k) => (boundary === 'zero' && C.onBoundary(k) ? 0 : a)),
      )
      near(g.dirichlet(field, v), eigenvalue * g.inner(field, v), 1e-5)
    })
  }
  const S = assemble(torus(12))
  for (const { eigenvalue, field } of lowest(torus(12), { count: 6 })) {
    const u = field.coefficients(),
      Ku = new Float64Array(S.n)
    S.stiffness(u, Ku)
    assert.ok(
      kernels.relative(
        Ku,
        u.map((a, i) => eigenvalue * S.mass[i] * a),
      ) < 2e-7,
    )
  }
})

test('separate pieces each keep their own functions, and units do not matter', () => {
  const { x, faces } = sphere(2),
    n = x.length / 3
  const two = {
    x: Float64Array.of(...x, ...x.map(v => 2 * v)),
    faces: Uint32Array.of(...faces, ...faces.map(i => i + n)),
  }
  // Eigenvalues 2/4 three times, 6/4 five times, then 2 for the small sphere.
  const one = values({ x, faces }, { count: 8 })
  const expected = [...one.map(v => v / 4), ...one.slice(0, 3)].sort((a, b) => a - b)
  values(two, { count: 11 }).forEach((v, k) => near(v / expected[k], 1, 1e-9))
  const effort = s =>
    eigenfunctions(meshMetric(triangleMesh({ x: x.map(v => s * v), faces })), { count: 8 }).report
      .iterations
  for (const s of [1e-6, 1e6]) {
    assert.ok(Math.abs(effort(s) - effort(1)) <= 1)
    values({ x: x.map(v => s * v), faces }, { count: 8 }).forEach((v, k) =>
      near((v * s * s) / one[k], 1, 1e-9),
    )
  }
})

test('every eigenvalue of a small mesh can be asked for', () => {
  // Each vertex of a regular octahedron has four neighbors, and the weights and
  // masses are all equal. The graph has eigenvalues 0, 4, 4, 4, 6, 6.
  const octahedron = {
    x: Float64Array.of(1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1),
    faces: Uint32Array.of(0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5),
  }
  values(octahedron, { count: 5 }).forEach((v, k) => near(v, [2, 2, 2, 3, 3][k], 1e-12))
  assert.throws(() => values(octahedron, { count: 6 }), /Too few/)

  // The sum of all eigenvalues is the trace.
  const all = values(sphere(2), { count: 161 })
  const S = assemble(sphere(2)),
    unit = new Float64Array(S.n),
    column = new Float64Array(S.n)
  let trace = 0
  for (let i = 0; i < S.n; i++) {
    unit[i] = 1
    S.stiffness(unit, column)
    trace += column[i] / S.mass[i]
    unit[i] = 0
  }
  near(all.reduce((sum, v) => sum + v, 0) / trace, 1, 1e-12)
  // Here the search runs out of room, and the constants must still stay out.
  values(sphere(2), { count: 60 }).forEach((v, k) => near(v / all[k], 1, 1e-9))
})

test('a run says when it failed and when it cut a repeated eigenvalue', () => {
  const g = meshMetric(triangleMesh(sphere(2)))
  const rushed = eigenfunctions(g, { count: 4, maxIterations: 2 })
  assert.equal(rushed.kind, 'failed')
  assert.equal(rushed.reason, 'limit')
  assert.ok(rushed.report.residual > 1e-7)
  assert.throws(() => requireComplete(rushed), /Incomplete/)
  const cut = eigenfunctions(g, { count: 2 })
  near(cut.report.next, cut.solution[1].eigenvalue, 1e-3)
  const whole = eigenfunctions(g, { count: 3 })
  assert.ok(whole.report.next > 2 * whole.solution[2].eigenvalue)
  for (const count of [0, 1.5, NaN]) assert.throws(() => eigenfunctions(g, { count }), /count/)
  assert.throws(() => eigenfunctions(g, { count: 162 }), /Too few/)
  assert.throws(() => eigenfunctions(g, { count: 3, boundary: 'fixed' }), /boundary/)
})
