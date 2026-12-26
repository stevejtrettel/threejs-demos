import assert from 'node:assert/strict'
import test from 'node:test'
import { surface, compute } from '../../demos/genus-two/model.ts'
import { basis, fiber, connection, developFlat, trace } from '../../demos/differentials/forms.ts'
import { uniformize, develop, abs, add, neg, apply } from '../../demos/differentials/hyperbolic.ts'

function solve(h, bend = 0) {
  const mesh = surface(h, bend)
  return basis({ mesh, ...compute(mesh, bend) })
}
const b = solve(0.07)
test('canonical pencil has degree two, branch values on the real structure and decreasing CR error', () => {
  const fine = solve(0.05)
  assert.ok(fine.cr < b.cr * 0.8)
  for (const p of fine.branch) assert.ok(Math.abs(abs(p) - 1) < 0.01)
  for (const data of [b, fine, solve(0.07, 0.55)]) {
    for (const t of [
      [0, 0],
      [0.4, 0.2],
      [1, 0],
      [-0.7, -0.3],
    ]) {
      const hits = fiber(data, t)
      assert.deepEqual(
        hits.map(x => x.sign),
        [1, 1],
      )
      const [a, c] = hits.map(x => x.position)
      assert.ok(Math.hypot(a[0] - c[0], a[1] + c[1], a[2] + c[2]) < 0.05)
    }
  }
})
test('two flat cones, a saddle connection and translated straight-line flow', () => {
  const flat = developFlat(b, [0, 0])
  assert.equal(flat.cones.length, 2)
  assert.equal(flat.flipped, 0)
  const saddle = connection(b, flat)
  assert.ok(saddle.travel > 0.27 && saddle.travel < 0.29)
  const { top } = b
  const h = top.side(0, 0)
  const p = [0, 1].map(
    j => (flat.z[h][j] + flat.z[top.next(h)][j] + flat.z[top.previous(h)][j]) / 3,
  )
  const angle = 0.41
  const path = trace(b, flat, h, p, angle, 2)
  assert.equal(path.stop, 'length')
  assert.ok(path.faces.length > 10)
  const delta = path.segments.reduce((v, [a, c]) => add(v, add(c, neg(a))), [0, 0])
  assert.ok(abs(add(delta, [-2 * Math.cos(angle), -2 * Math.sin(angle)])) < 1e-10)
  const folded = developFlat(b, [0.4, 0.2])
  assert.ok(folded.flipped > 0)
  assert.equal(connection(b, folded), undefined)
})
test('uniformization flattens angle defects and recovers side pairings on both metrics', () => {
  for (const mesh of [b.surface, surface(0.05, 0.55)]) {
    const metric = uniformize(mesh)
    assert.ok(metric.norm < 1e-9)
    assert.ok(Math.abs(metric.area - 4 * Math.PI) < 1e-7)
    const { neighbors, polygon, area } = develop(mesh, metric)
    assert.ok(Math.abs(area - 4 * Math.PI) < 1e-7)
    assert.equal(neighbors.length, polygon.length)
    for (const [i, g] of neighbors.entries()) {
      const copy = polygon.map(x => apply(g, x))
      const a = polygon[i],
        c = polygon[(i + 1) % polygon.length]
      assert.ok(
        copy.some(
          (v, k) =>
            abs(add(v, neg(c))) < 1e-7 && abs(add(copy[(k + 1) % copy.length], neg(a))) < 1e-7,
        ),
      )
    }
  }
})
