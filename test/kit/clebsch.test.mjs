import { hessian, principal } from '../../demos/clebsch/curvature.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { field, gradient, seed, radius } from '../../demos/clebsch/cubic.ts'
import { boundaryFirst, project } from '../../demos/clebsch/boundary.ts'
import { Topology } from '../../demos/half-edge/topology.ts'
import { solve, clip } from '../../demos/clebsch/model.ts'

test('Clebsch seed and analytic differential', () => {
  assert.ok(Math.abs(field(...seed)) < 1e-12)
  const p = [0.35, -0.7, 0.25]
  for (const [i, g] of gradient(...p).entries()) {
    const sample = (h) => field(...p.map((x, j) => (i === j ? x + h : x)))
    assert.ok(Math.abs((sample(1e-5) - sample(-1e-5)) / 2e-5 - g) < 1e-7)
  }
})
for (const [method, levels] of [
  [0, [0.055, 0.04, 0.029]],
  [1, [23, 31, 41]],
  [2, [0.055, 0.04, 0.029]],
  [3, [0.055, 0.04, 0.029]],
]) {
  test(
    ['Atlas', 'Grid', 'Repaired cut', 'Boundary first'][method] +
      ' resolves the clipped cubic at all three resolutions',
    () => {
      let previous = Infinity
      for (const h of levels) {
        const m = solve(method, h)
        assert.equal(m.components, 1)
        assert.equal(m.chi, -5)
        assert.equal(m.loops.length, 1)
        assert.ok(m.rimError < 1e-10)
        assert.equal(m.flipped, 0)
        assert.ok(m.rms < previous)
        assert.ok(Math.abs(m.area - 10.54) < 0.03)
        if (method >= 2) {
          assert.equal(m.poor, 0)
          assert.ok(m.longest / m.shortest < (method === 3 ? 1.002 : 1.7))
          assert.ok(m.chordError < 0.55 * h * h)
          assert.ok(m.scores.every((q) => q >= 0.3 && q <= 1))
        }
        previous = m.rms
        for (let k = 0; k < m.x.length; k += 3) {
          const p = m.x.subarray(k, k + 3)
          assert.ok(Math.hypot(...p) <= radius + 1e-10)
          assert.ok(Math.abs(field(...p)) / Math.hypot(...gradient(...p)) < 2e-11)
        }
      }
    },
  )
}

test('A plane can trim a sphere and seed its cap independently of the cubic', () => {
  const pair = [(p) => [(p.reduce((s, x) => s + x * x, 0) - 1) / 2, p], (p) => [p[2] - 0.2, [0, 0, 1]]]
  const raw = boundaryFirst(pair, [0.98, 0, 0.2], 0.12)
  const mesh = new Topology(raw.points.length, Uint32Array.from(raw.faces.flat()))
  assert.equal(mesh.chi, 1)
  assert.equal(mesh.boundary.length, 1)
  for (const [i, p] of raw.points.entries()) {
    assert.ok(Math.abs(pair[0](p)[0]) < 1e-10)
    assert.ok(mesh.onBoundary(i) ? Math.abs(p[2] - 0.2) < 1e-10 : p[2] < 0.2)
  }
  const triangle = clip(
    {
      points: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      faces: [[0, 1, 2]],
    },
    pair,
  )
  assert.equal(triangle.faces.length, 2)
  assert.equal(triangle.points.filter((p) => Math.abs(p[2] - 0.2) < 1e-10).length, 2)
  const exact = clip(
    {
      points: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, -1],
      ],
      faces: [[0, 1, 2]],
    },
    [pair[0], (p) => [p[0] - p[1], [1, -1, 0]]],
  )
  assert.equal(exact.points.length, 3)
  assert.equal(exact.faces.length, 1)
  assert.throws(() => project([pair[0], pair[0]], [1, 0, 0]), /correction failed/)
})

test('Hessian matches the differential and tangent restriction recovers sphere and saddle curvatures', () => {
  const p = [0.29, -0.71, 0.4],
    H = hessian(p)
  for (let i = 0; i < 3; i++) {
    const sample = (t) => gradient(...p.map((x, j) => (i === j ? x + t : x)))
    const plus = sample(1e-5),
      minus = sample(-1e-5)
    for (let j = 0; j < 3; j++) assert.ok(Math.abs(H[i][j] - (plus[j] - minus[j]) / 2e-5) < 1e-7)
  }
  for (const k of principal(
    [0, 1, Math.sqrt(3)],
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
  ))
    assert.ok(Math.abs(k - 0.5) < 1e-12)
  assert.deepEqual(
    principal(
      [0, 0, 1],
      [
        [0, 2, 0],
        [2, 0, 0],
        [0, 0, 0],
      ],
    ),
    [-2, 2],
  )
  assert.throws(() => principal([0, 0, 0], H), /Critical/)
})

test('Curvature-adaptive charts improve error at comparable triangle counts with the same prescribed loop', () => {
  for (const h of [0.055, 0.04, 0.029]) {
    const base = solve(3, h),
      m = solve(4, h)
    assert.equal(m.components, 1)
    assert.equal(m.chi, -5)
    assert.equal(m.loops.length, 1)
    const rim = base.loops[0].length
    assert.equal(m.loops[0].length, rim)
    assert.deepEqual(m.x.slice(0, 3 * rim), base.x.slice(0, 3 * rim))
    assert.equal(m.flipped, 0)
    assert.equal(m.poor, 0)
    assert.ok(Math.abs(m.faces.length / base.faces.length - 1) < 0.05)
    assert.ok(m.rms < base.rms * 0.75)
    assert.ok(m.worst < base.worst * 0.5)
    assert.ok(m.errors.every((x) => Number.isFinite(x)))
    const meanEdge = (predicate) => {
      let sum = 0,
        n = 0
      for (let k = 0; k < m.faces.length; k++) {
        const a = m.faces[k],
          b = m.faces[k % 3 === 2 ? k - 2 : k + 1]
        if (predicate(m.curvature[a])) {
          sum += Math.hypot(...[0, 1, 2].map((i) => m.x[3 * a + i] - m.x[3 * b + i]))
          n++
        }
      }
      return sum / n
    }
    assert.ok(meanEdge((k) => k > 6) < 0.65 * meanEdge((k) => k < 1))
  }
})
