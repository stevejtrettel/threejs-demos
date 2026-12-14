import test from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../../demos/homotopy/examples.ts'
import {
  system,
  seeds,
  follow,
  chart,
  read,
  groups,
  agree,
  distance,
  kind,
  residual,
} from '../../demos/homotopy/solver.ts'

const track = (sys, h) => seeds(sys).map((p) => follow(sys, p, h))
const end = (path) => path.samples.at(-1)
const expected = [
  [9, 0, 0, 9],
  [2, 2, 0, 4],
  [2, 0, 2, 4],
  [3, 0, 0, 4],
  [1, 0, 0, 3],
  [16, 0, 0, 16],
]
examples.forEach(([name, a, b], i) =>
  test('homotopy · ' + name, () => {
    const sys = system(a, b),
      paths = track(sys)
    const labels = groups(paths).map((g) => kind(end(paths[g[0]]).p))
    assert.deepEqual(
      [
        ...['real', 'complex', 'infinity'].map((k) => labels.filter((x) => x === k).length),
        paths.length,
      ],
      expected[i],
    )
    for (const path of paths) {
      assert.equal(end(path).t, 1)
      let t = -1
      for (const s of path.samples) {
        assert.ok(s.t > t)
        assert.ok(residual(sys, s.p, s.t) < 1e-9)
        t = s.t
      }
      for (const u of [0.013, 0.5, 0.948, 0.999999]) {
        const s = read(sys, path, u)
        assert.equal(s.t, u)
        assert.ok(residual(sys, s.p, u) < 1e-9)
      }
    }
    assert.ok(agree(paths, track(system(a, b, 2.55), 0.012)))
  }),
)
test('circles reach both circular points and both Euclidean intersections', () => {
  const paths = track(system(...examples[2].slice(1)))
  const points = paths.map((path) => end(path).p)
  assert.ok(paths.some((path) => new Set(path.samples.map((s) => s.patch)).size > 1))
  for (const sign of [-1, 1]) {
    const circular = [
      [1, 0],
      [0, sign],
      [0, 0],
    ]
    const finite = [
      [0.5, 0],
      [sign * Math.sqrt(0.75), 0],
      [1, 0],
    ]
    for (const q of [circular, finite]) assert.ok(points.some((p) => distance(p, q) < 1e-10))
  }
  assert.ok(agree(paths, paths.slice().reverse()))
  assert.ok(!agree(paths, [paths[1], ...paths.slice(1)]))
})
test('tangent and cusp paths meet at a singular origin', () => {
  for (const [i, n] of [
    [3, 2],
    [4, 3],
  ]) {
    const paths = track(system(...examples[i].slice(1)))
    const cluster = groups(paths).find((g) => g.length === n)
    assert.ok(cluster)
    for (const j of cluster) {
      const s = end(paths[j])
      assert.ok(s.jacobian < 1e-8)
      assert.ok(
        distance(s.p, [
          [0, 0],
          [0, 0],
          [1, 0],
        ]) < 1e-9,
      )
    }
  }
})
test('projective distance ignores complex scaling and chart choice', () => {
  const p = [
    [2, -3],
    [1, 2],
    [0, 0],
  ]
  assert.ok(
    distance(p, [
      [3, 2],
      [-2, 1],
      [0, 0],
    ]) < 1e-14,
  )
  assert.ok(distance(chart(p, 0), chart(p, 1)) < 1e-14)
})
test('reject common components and distinguish unfinished paths', () => {
  assert.throws(() => system('x*y', 'x*(y+1)'), /share a component/)
  assert.throws(() => system('(y-x^2)*x', '(y-x^2)*(x+1)'), /share a component/)
  assert.throws(() => system('x^5', 'y'), /degree/)
  const sys = system('x', 'y')
  const stopped = follow(sys, seeds(sys)[0], 1e-17)
  assert.equal(stopped.reason, 'unresolved')
  assert.deepEqual(groups([stopped]), [])
  assert.ok(!agree([stopped], [stopped]))
})
