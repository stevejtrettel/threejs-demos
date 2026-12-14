import test from 'node:test'
import assert from 'node:assert/strict'
import { models, flow } from '../../demos/atlas/models.ts'
import { grow, correct, tangent, dot, dist2, shift } from '../../demos/atlas/solve.ts'
import { topology, triangulate } from '../../demos/atlas/mesh.ts'

for (const [index, m] of models.entries())
  test(m.name + ' charts, dual sites and oriented triangulation', () => {
    const areas = []
    for (const scale of [1.2, 1, 0.8]) {
      const h = scale * m.h
      const { charts, limited, rejected } = grow(m.system, m.seed, h)
      assert.equal(limited, false)
      if (!m.cutaway) assert.equal(rejected, 0)
      for (const {
        p,
        frame: [u, v],
      } of charts) {
        assert.ok(
          Math.abs(dot(u, v)) < 1e-10 &&
            Math.abs(dot(u, u) - 1) < 1e-10 &&
            Math.abs(dot(v, v) - 1) < 1e-10,
        )
        for (const [f, row] of m.system(p)) {
          assert.ok(Math.abs(f) < 1e-9)
          assert.ok(Math.abs(dot(u, row)) < 1e-10 && Math.abs(dot(v, row)) < 1e-10)
        }
      }
      const { faces, dual } = triangulate(m.system, charts, h)
      assert.deepEqual(topology(charts.length, faces), {
        chi: [2, 0, 0, 2, -8, -54][index],
        components: 1,
        pinched: 0,
        open: 0,
        bad: 0,
        unused: 0,
      })
      let area = 0
      faces.forEach(([i, j, k], id) => {
        const o = dual[id],
          a = charts[i].p,
          b = charts[j].p,
          c = charts[k].p
        for (const [f] of m.system(o)) assert.ok(Math.abs(f) < 1e-9)
        const r = dist2(o, a)
        assert.ok(Math.abs(r - dist2(o, b)) < 1e-9 && Math.abs(r - dist2(o, c)) < 1e-9)
        assert.ok(charts.every(({ p }) => dist2(o, p) >= r - 1e-9))
        const u = shift(b, a, -1),
          v = shift(c, a, -1)
        area += Math.sqrt(dot(u, u) * dot(v, v) - dot(u, v) ** 2) / 2
      })
      areas.push(area)
    }
    const exact = [4 * Math.PI, 1.8 * Math.PI ** 2, 4 * Math.PI ** 2][index]
    if (exact) {
      assert.ok(Math.abs(areas[2] - exact) < Math.abs(areas[0] - exact))
      assert.ok(Math.abs(areas[2] / exact - 1) < 0.015)
    }
  })
test('corrector preserves chart coordinates and rejects singular constraints', () => {
  const { system, seed } = models[0],
    frame = tangent(system, seed)
  const prediction = [1, 0.2, 0.3],
    point = correct(system, prediction, frame)
  assert.ok(point && point[1] === 0.2 && point[2] === 0.3)
  assert.equal(tangent(system, [0, 0, 0]), null)
  assert.equal(
    tangent(
      () => [
        [0, [1, 0, 0, 0]],
        [0, [2, 0, 0, 0]],
      ],
      [0, 0, 0, 0],
    ),
    null,
  )
  assert.equal(grow(system, seed, 0.2, 5).limited, true)
})
test('differentiate the discrete flow and distinguish solve tolerance from integration error', () => {
  const m = models[3],
    eps = 1e-6
  const { charts } = grow(m.system, m.seed, m.h)
  let error48 = 0,
    error96 = 0
  for (const { p: x } of charts) {
    const [q, p, z] = x
    const [[, g]] = m.system(x)
    for (let i = 0; i < 3; i++) {
      const d = [0, 0, 0]
      d[i] = eps
      const diff = (m.system(shift(x, d))[0][0] - m.system(shift(x, d, -1))[0][0]) / (2 * eps)
      assert.ok(Math.abs(g[i] - diff) < 1e-7)
    }
    assert.ok(Math.abs(Math.hypot(...m.view(x, 1)) - 1) < 1e-9)
    const ref = flow(q, p, 1, 384)
    const error = (n) => {
      const y = flow(q, p, 1, n)
      return Math.hypot(y.q - ref.q, y.p - ref.p)
    }
    error48 = Math.max(error48, error(48))
    error96 = Math.max(error96, error(96))
    assert.equal(m.view(x, 0.5)[2], z)
  }
  assert.ok(error48 > 1e-8 && error96 < 0.27 * error48)
})

test('detect two tetrahedra sharing only their apex despite paired edges', () => {
  const tetra = (a, b, c) => [
    [0, a, b],
    [0, b, c],
    [0, c, a],
    [a, c, b],
  ]
  const result = topology(7, [...tetra(1, 2, 3), ...tetra(4, 5, 6)])
  assert.equal(result.open + result.bad, 0)
  assert.equal(result.pinched, 1)
})
