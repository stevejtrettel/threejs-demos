import assert from 'node:assert/strict'
import test from 'node:test'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { evaluate, jet } from 'kit/math/functions'
import { stableNormBalls, markedFan } from '../../demos/stable-area/model.ts'
import { study } from '../../demos/stable-area/study.ts'
import { referenceArea, secondDifference } from '../../demos/stable-area/reference.mjs'
import { fan } from '../../demos/stable-area/fan.ts'

const near = (v, w, tol = 1e-13) => assert.ok(Math.abs(v - w) < tol, v + ' vs ' + w)
const det = ([p, q], [r, s]) => p * s - q * r
const area = points =>
  points.reduce((s, p, i) => s + det(p, points[(i + 1) % points.length]), 0) / 2

test('hex reference values, sign reversal and fixed-fan Hessian symmetry', () => {
  const rows = study().compare([0, 0])
  const hex = rows[7]
  const { inner, outer, unresolved, certified } = hex.ball.areaEstimate
  near(inner, 0.891803156802889113)
  near(outer, 0.891803166092585222)
  assert.equal(unresolved, 0)
  assert.equal(certified, false)
  near(hex.aa, 0.0256261156696509)
  near(rows[0].aa, -0.09272201750749964)
  assert.ok(rows[1].aa > 0)
  for (const [i, { aa, ab, bb, ball }] of rows.entries()) {
    near(aa, bb)
    near(ab, 0)
    if (i) assert.ok(ball.areaEstimate.inner > rows[i - 1].ball.areaEstimate.inner)
    if (i && i < 8) assert.ok(ball.areaEstimate.outer < rows[i - 1].ball.areaEstimate.outer)
  }
})

test('oriented primitive neighbors, antipodes and support tips reconstruct both areas', () => {
  const family = stableNormBalls()
  for (const n of [1, 3, 6, 8]) {
    const B = prepare(family, markedFan(n))
    for (const p of [
      [0, 0],
      [0.12, -0.07],
    ]) {
      const { polygon, caps, areaEstimate, report } = requireComplete(solve(family.at(p), B))
      const m = polygon.length / 2,
        outline = []
      assert.equal(caps.length, m)
      for (let i = 0; i < 2 * m; i++) {
        const u = polygon[i],
          v = polygon[(i + 1) % (2 * m)]
        const [x, y] = u.slope,
          [r, s] = v.slope,
          a = x + r,
          b = y + s
        assert.equal(det(u.slope, v.slope), 1)
        assert.ok(x * x - x * y + y * y <= n * n && a * a - a * b + b * b > n * n)
        near(u.length, 2 * Math.acosh(u.trace / 2))
        const opposite = polygon[(i + m) % (2 * m)]
        near(u.point[0], -opposite.point[0])
        near(u.point[1], -opposite.point[1])
        const cap = caps[i % m]
        assert.equal(cap.kind, 'estimated')
        outline.push(
          u.point,
          cap.tip.map(t => (i < m ? t : -t)),
        )
      }
      near(area(polygon.map(v => v.point)), areaEstimate.inner)
      near(area(outline), areaEstimate.outer)
      near(areaEstimate.inner, referenceArea(n, p))
      assert.ok(report.residual <= report.tolerance && report.correction <= report.tolerance)
    }
  }
  // Opposite trace distinguishes the two possible roots of the cubic.
  const { marked } = fan(1)
  assert.deepEqual([...evaluate(marked, [3, 6, 3]).slice(0, 3)], [3, 3, 3])
  assert.deepEqual([...evaluate(marked, [3, 3, 3]).slice(0, 3)], [3, 3, 6])
})

test('implicit jet agrees with independent bisection and shoelace differences', () => {
  const family = stableNormBalls()
  for (let n = 1; n <= 10; n++) {
    const B = prepare(family, markedFan(n))
    for (const p of [
      [0, 0],
      [0.12, -0.07],
    ]) {
      const J = jet(B.innerArea, p, 2)
      near(J.partial(0, 0)[0], referenceArea(n, p))
      for (const h of [0.01, 0.005]) near(J.partial(2, 0)[0], secondDifference(n, p, h), 2e-9)
    }
  }
})

test('lost support precision withholds the outer estimate and preserves a serializable polygon', () => {
  const family = stableNormBalls()
  const B = prepare(family, markedFan(10))
  const ball = requireComplete(solve(family.at([0, 0]), B))
  const { inner, outer, unresolved, certified } = ball.areaEstimate
  assert.ok(unresolved > 0)
  assert.equal(unresolved, ball.caps.filter(c => c.kind === 'unresolved').length)
  assert.equal(outer, undefined)
  assert.equal(certified, false)
  near(inner, referenceArea(10, [0, 0]))
  const saved = JSON.parse(JSON.stringify(ball))
  assert.equal(saved.report.cutoff, 10)
  assert.equal(saved.polygon.length, 228)
  assert.equal(saved.areaEstimate.outer, undefined)
  near(area(saved.polygon.map(v => v.point)), inner)
})

test('retained answers own their vertices, chart point and family identity', () => {
  const family = stableNormBalls(),
    B = prepare(family, markedFan(8))
  const p = [0, 0],
    request = family.at(p)
  p[0] = 0.2
  const original = requireComplete(solve(request, B))
  const saved = JSON.stringify(original)
  const changed = requireComplete(solve(family.at(p), B))
  assert.notEqual(changed.areaEstimate.inner, original.areaEstimate.inner)
  assert.deepEqual(original.report.point, [0, 0])
  assert.equal(JSON.stringify(original), saved)
  assert.throws(() => {
    original.polygon[0].point[0] = 1
  }, TypeError)
  assert.throws(() => solve(stableNormBalls().at([0, 0]), B), /Different marked family/)
  assert.throws(() => family.at([0.26, 0]), /Outside/)
  assert.throws(() => jet(B.innerArea, [0, -0.26], 2), /outside/)
  assert.throws(() => markedFan(11), RangeError)
})
