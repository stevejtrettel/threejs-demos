import test from 'node:test'
import assert from 'node:assert/strict'
import { det, critical, land, inverse, newton, distance } from '../../demos/ray-map/model.ts'
import { evaluate, polynomial } from '../../demos/implicit-curves/model.ts'

test('critical rays satisfy the independent implicit polynomial, including cusps', () => {
  for (const a of [0.55, 0.8, 1, 1.08]) {
    for (let i = 0; i < 120; i++) {
      const p = critical((i * Math.PI) / 60, a),
        q = land(p, a)
      assert.ok(Math.abs(det(p, a)) < 1e-12)
      assert.ok(Math.abs(evaluate(polynomial(0, a), q.x, q.y)) < 1e-10)
      const rays = inverse(q, a)
      assert.equal(rays.length, i % 40 ? 3 : 2, 'angle index ' + i + ' at ' + a)
      assert.ok(rays.some((r) => distance(r, p) < 1e-6))
    }
  }
})
test('regular inverse roots, orientation and signed degree across the receiver', () => {
  for (const a of [0.55, 1, 1.08])
    for (let i = -18; i <= 18; i++)
      for (let j = -18; j <= 18; j++) {
        const q = { x: i * 0.187, y: j * 0.187 }
        const f = evaluate(polynomial(0, a), q.x, q.y)
        if (Math.abs(f) < 1e-7) continue
        const rays = inverse(q, a)
        assert.equal(rays.length, f < 0 ? 4 : 2)
        assert.ok(rays.every((p) => distance(land(p, a), q) < 1e-10))
        assert.equal(
          rays.reduce((s, p) => s + Math.sign(det(p, a)), 0),
          -2,
        )
      }
})
test('Newton is local and detects singular seeds', () => {
  const q = { x: 0.42, y: 0.35 }
  assert.equal(newton({ x: 1, y: 0 }, q, 1, true).status, 'singular')
  for (const p of inverse(q, 1)) {
    const run = newton({ x: p.x + 0.08, y: p.y + 0.07 }, q, 1, true)
    assert.equal(run.status, 'converged')
    assert.ok(distance(run.path.at(-1), p) < 1e-9)
    const errors = run.path.map((x) => distance(land(x, 1), q))
    assert.ok(errors.every((x, i) => !i || x < errors[i - 1]))
  }
})
