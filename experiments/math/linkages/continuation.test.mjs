import test from 'node:test'
import assert from 'node:assert/strict'
import { compose, evaluate, linearize, scalar, space } from 'kit/math/functions'
import { follow, turningJet } from './continuation.ts'
import { platformLoop } from './platform.ts'
import { certifyPose, separate } from './certificate.ts'
import { max } from './rows.ts'

function near(x, y, t = 1e-9) {
  assert.ok(Math.abs(x - y) <= t, x + ' vs ' + y)
}
function same(a, b, t) {
  assert.equal(a.length, b.length)
  a.forEach((x, i) => near(x, b[i], t))
}
const xy = space('xy', 2)
const circle = scalar(xy, (x, y) => x.square().add(y.square()).sub(1))
const y = scalar(xy, (_x, y) => y)
const origin = Float64Array.of(1, 0)

test('regular circle, seam, two roots inside a step near a fold and one root at a fold', () => {
  const C = follow(circle, y, origin, { step: 0.18 })
  assert.equal(C.reason, 'closed')
  same(
    C.folds.map((t) => t.value),
    [1, -1],
  )
  same(
    C.folds.map((t) => turningJet(circle, y, t).second),
    [-1, 1],
  )
  assert.equal(C.crossings(0).length, 2)
  assert.equal(C.crossings(1).length, 1)
  assert.equal(C.crossings(1.001).length, 0)
  const [a, b] = C.crossings(1 - 1e-6)
  assert.ok(a.point[0] > 0 && b.point[0] < 0)
  near(a.point[0], -b.point[0])
  for (let i = 0; i < 101; i++) {
    const t = C.at((C.length * i) / 101)
    near(Math.hypot(...t.point), 1, 1e-11)
    near(t.value, t.point[1])
  }
  assert.throws(() => C.at(-0.1), RangeError)
  assert.throws(() => C.crossings(NaN), RangeError)
})

test('tracking budgets and actual singularities are distinct from turning points', () => {
  const short = follow(circle, y, origin, { limit: 5 })
  assert.equal(short.reason, 'step limit')
  assert.equal(short.samples.length, 5)
  assert.throws(() => follow(circle, y, Float64Array.of(0, 1)), /regular seed/)
  assert.throws(() => follow(circle, y, Float64Array.of(2, 0)), /regular seed/)
  const cross = scalar(xy, (x, y) => x.mul(y))
  const path = follow(cross, y, Float64Array.of(0, -1))
  assert.equal(path.reason, 'possible rank loss')
  assert.equal(path.folds.length, 0)
  assert.ok(path.samples.every((t) => t.value < 0))
})

const P = platformLoop()
test('five fixed legs, six simple folds and a closed path above the base at sampled points', () => {
  assert.equal(P.curve.reason, 'closed')
  assert.equal(P.turns.length, 6)
  assert.equal(P.matches.length, 4)
  const { samples } = P.curve
  same(samples[0].point, samples.at(-1).point)
  for (const q of samples) {
    const p = P.model.unpack(q.point)
    assert.ok(p.slice(0, 6).every((x) => x[2] > 0.11))
    for (const [i, [a, b]] of P.legs.entries()) {
      const length = Math.hypot(...p[a].map((x, j) => x - p[b][j]))
      near(length, i === P.leg ? q.value : P.lengths[i], 1e-10)
    }
    near(max(P.model.residual(q.point)), 0, 1e-10)
  }
  for (const t of P.turns) {
    near(t.first, 0, 1e-10)
    assert.ok(Math.abs(t.second) > 0.05)
    assert.equal(P.fixed.inspect(t.point).rank, 17)
    assert.throws(() => P.model.chart(t.point, { drivers: P.drivers }), /Singular local coordinates/)
    const d = 0.001
    const left = P.curve.at(t.s - d),
      right = P.curve.at(t.s + d)
    assert.ok(left.rate * right.rate < 0)
    assert.equal(Math.sign(t.second), Math.sign(right.value - t.value))
  }
})

test('each branch differentiates the same measurement at the very same input', () => {
  same(
    P.matches.map((x) => x.height),
    [2.6, 2.2898025037, 2.0054813608, 1.6917453148],
  )
  for (const hit of P.matches) {
    const F = hit.branch.lift,
      L = linearize(F, P.lengths)
    same(L.value, hit.point)
    const a = linearize(P.height, L.value).pull([1])
    same(L.pull(a), hit.gradient)
    for (let i = 0; i < 6; i++) {
      const u = P.lengths.slice()
      const value = (h) => {
        u[i] = P.lengths[i] + h
        return evaluate(P.height, evaluate(F, u))[0]
      }
      near((value(1e-5) - value(-1e-5)) / 2e-5, hit.gradient[i], 2e-6)
    }
  }
})

test('disjoint exact contraction boxes certify four roots and all 24 derivative signs', () => {
  const boxes = P.matches.map((m) => certifyPose(m.point))
  assert.ok(separate(boxes))
  assert.equal(separate([boxes[0], boxes[0]]), false)
  for (const [i, b] of boxes.entries()) {
    assert.ok(b.above && b.unique)
    assert.ok(b.Q * 100000n < b.scale ** 2n)
    assert.ok(b.B + b.radius * b.Q < b.radius * b.scale * b.scale)
    assert.ok(b.signs.every((v) => v !== 0))
    same(b.signs, P.matches[i].gradient.map(Math.sign))
  }
  assert.equal(certifyPose(P.matches[0].point, 1000000000000n).unique, false)
  const bad = P.matches[0].point.slice()
  bad[8] += 0.001
  assert.equal(certifyPose(bad).unique, false)
})

test('smaller steps and reversed orientation recover the same poses, folds and sensitivities', () => {
  const reverse = platformLoop(4, { step: 0.04, direction: -1 })
  assert.equal(reverse.curve.reason, 'closed')
  same(
    reverse.turns.map((t) => t.value).reverse(),
    P.turns.map((t) => t.value),
  )
  assert.equal(reverse.matches.length, P.matches.length)
  for (const [i, m] of P.matches.entries()) {
    const q = reverse.matches.at(-i)
    same(m.point, q.point)
    same(m.gradient, q.gradient)
    near(m.rate, -q.rate)
  }
})

test('freeing a different leg recovers the four poses on a different closed curve', () => {
  const other = platformLoop(1)
  assert.equal(other.curve.reason, 'closed')
  assert.ok(other.curve.length > P.curve.length + 10)
  assert.equal(other.matches.length, 4)
  for (const m of other.matches) {
    const q = P.matches.find((t) => Math.abs(t.height - m.height) < 1e-8)
    assert.ok(q)
    same(m.point, q.point)
    same(m.gradient, q.gradient)
  }
})

test('the finite extension in the illustration follows each local inverse', () => {
  const u = P.lengths.slice()
  u[P.leg] += 0.01
  const moved = P.curve.crossings(u[P.leg])
  assert.equal(moved.length, 4)
  for (const [i, t] of moved.entries()) {
    const m = P.matches[i]
    const q = evaluate(m.branch.lift, u)
    same(t.point, q, 1e-9)
    near(Math.sign(q[8] - m.height), Math.sign(m.gradient[P.leg]))
  }
})

test('the third leg trace gives additional configurations below the anchor plane', () => {
  const other = platformLoop(2, { step: 0.1, limit: 1600 })
  assert.equal(other.curve.reason, 'closed')
  assert.equal(other.turns.length, 20)
  const boxes = other.matches.map((m) => certifyPose(m.point))
  assert.equal(boxes.length, 6)
  assert.ok(separate(boxes) && boxes.every((b) => b.unique))
  assert.equal(boxes.filter((b) => b.below).length, 2)
  assert.equal(boxes.filter((b) => b.above).length, 4)
})

test('compose a height measurement with the path, respecting its chord parameter and knots', () => {
  const path = P.curve.path
  const h = compose(P.height, path)
  const [a, b] = P.curve.samples.slice(12, 14)
  const s = a.s * 0.8 + b.s * 0.2
  const L = linearize(h, [s]),
    step = 1e-5
  const diff = (evaluate(h, [s + step])[0] - evaluate(h, [s - step])[0]) / (2 * step)
  near(L.push([1])[0], diff, 1e-8)
  near(L.pull([1])[0], diff, 1e-8)
  same(evaluate(path, [a.s]), a.point)
  assert.throws(() => linearize(path, [a.s]), /at a knot/)
  const atTurn = P.turns[0]
  same(evaluate(path, [atTurn.s]), atTurn.point)
})
