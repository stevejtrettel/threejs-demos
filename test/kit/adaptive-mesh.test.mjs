import test from 'node:test'
import assert from 'node:assert/strict'
import { Topology } from '../../demos/half-edge/topology.ts'
import { seam, CornerField, EdgeLengths } from '../../demos/half-edge/changes.ts'
import { example } from '../../demos/half-edge/examples.ts'
import { distances } from '../../demos/half-edge/operators.ts'
import { connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { Adaptive } from '../../demos/adaptive-mesh/model.ts'

test('midpoint transfer preserves distinct UV charts on both sides', () => {
  const m = new Topology(4, Uint32Array.of(0, 1, 2, 1, 0, 3))
  const uv = new Float64Array(64)
  for (let i = 0; i < m.H; i++) {
    uv[2 * i] = m.tail[i]
    uv[2 * i + 1] = m.face[i]
  }
  assert.ok(seam(m, 0, uv))
  const field = new CornerField(m, uv)
  const c = m.split(0)
  field.update(c)
  for (let i = 0; i < m.H; i++)
    if (!m.exterior(i)) {
      assert.equal(uv[2 * i], m.tail[i] === 4 ? 0.5 : m.tail[i])
      assert.equal(uv[2 * i + 1], m.face[i] % 2)
    }
  assert.ok(seam(m, 0, uv))
  assert.ok(seam(m, c.second, uv))
  const collapse = m.contract(m.find(4, 0))
  field.update(collapse)
  m.validate()
  assert.throws(() => field.update(c), /Stale/)
})
test('continuous corner attributes survive a diagonal flip, stale metric snapshots fail', () => {
  const m = new Topology(4, Uint32Array.of(0, 1, 2, 1, 0, 3))
  const x = Float64Array.of(0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0)
  const metric = new EdgeLengths(m, x)
  const values = Float64Array.from(m.tail)
  const field = new CornerField(m, values, 1)
  assert.ok(!seam(m, 0, values, 1))
  const c = m.flip(0)
  assert.throws(() => metric.lengths, /Stale/)
  metric.update(c, x)
  assert.throws(() => metric.update(c, x), /order/)
  field.update(c)
  assert.deepEqual(values, Float64Array.from(m.tail))
  assert.deepEqual(metric.lengths, distances(m, x))
})
test('corner transfers require the exact predecessor, including the first update', () => {
  const { x, faces } = example(2)
  const m = new Topology(x.length / 3, faces)
  const metric = new EdgeLengths(m, x)
  const original = metric.snapshot()
  const labels = () => Float64Array.from(m.tail.subarray(0, m.H))
  const data = labels()
  const missed = new CornerField(m, data, 1)
  const current = new CornerField(m, labels(), 1)
  const other = new Topology(m.V, faces)
  const first = m.flip(0)
  assert.throws(() => current.update(other.flip(0)), /Stale/)
  current.update(first)
  metric.update(first, x)
  assert.notEqual(metric.lengths[0], original[0])
  assert.throws(() => current.update(first), /Stale/)
  const second = m.flip(20)
  const saved = data.slice()
  assert.throws(() => missed.update(second), /Stale/)
  assert.throws(() => missed.values, /Stale/)
  assert.deepEqual(data, saved)
  current.update(second)
  assert.deepEqual(current.values, labels())
})
for (const ring of [false, true])
  test(
    (ring ? 'torus' : 'sphere') +
      ' · moving refinement stays a valid surface and keeps outward orientation',
    () => {
      for (const smooth of [false, true]) {
        const a = new Adaptive(ring)
        let operations = 0
        for (let j = 0; j <= 36; j++) {
          const before = a.C.vertices
          const f = a.adapt((j * 2 * Math.PI) / 36 - 1, 0.78, j ? 3 : 6, smooth)
          assert.equal(a.C.euler, ring ? 0 : 2)
          assert.equal(a.C.loops().length, 0)
          assert.equal(a.C.vertices, before + f.counts.split - f.counts.contract)
          operations += f.counts.split + f.counts.contract + f.counts.flip
          assert.equal(connectivity(triangleMesh(f)).edges, a.C.edges)
          assert.ok(f.within > (smooth ? 0.93 : 0.83))
          assert.ok(f.minAngle > (smooth ? 25 : 12))
          assert.ok(f.field.every(x => x >= 0.06 && x <= 0.94))
          for (let i = 0; i < a.C.vertices; i++) {
            const [x, y, z] = a.point(i)
            assert.ok(
              Math.abs(Math.hypot(Math.hypot(x, y) - (ring ? 0.9 : 0), z) - (ring ? 0.38 : 1)) <
                1e-12,
            )
          }
          for (let i = 0; i < f.faces.length; i += 3) {
            const p = a.point(f.faces[i]),
              u = a.point(f.faces[i + 1]).map((v, k) => v - p[k]),
              v = a.point(f.faces[i + 2]).map((v, k) => v - p[k])
            const normal = [
              u[1] * v[2] - u[2] * v[1],
              u[2] * v[0] - u[0] * v[2],
              u[0] * v[1] - u[1] * v[0],
            ]
            const scale = ring ? 0.9 / Math.hypot(p[0], p[1]) : 0
            const outward = [p[0] * (1 - scale), p[1] * (1 - scale), p[2]]
            assert.ok(normal.reduce((sum, v, k) => sum + v * outward[k], 0) > 0)
          }
        }
        assert.ok(operations > 1000)
      }
    },
  )
