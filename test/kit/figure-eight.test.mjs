import test from 'node:test'
import assert from 'node:assert/strict'
import { norm } from 'kit/math'
import { planarThreeBody } from 'kit/subjects/three-body'
import { orbit, period, player, problem } from '../../demos/figure-eight/model.ts'

function near(actual, expected, tolerance = 2e-11) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}

test('Jacobi shapes retain orientation and forget similarities', () => {
  for (const sign of [-1, 1]) {
    const q = Float64Array.of(0, 0, 2, 0, 1, sign * Math.sqrt(3))
    near(problem.area(q), sign * Math.sqrt(3))
    near(problem.shape(q)[2], sign)
  }
  const unequal = planarThreeBody([3, 4, 5])
  const p = unequal.shape(Float64Array.of(0, 0, 1, 1, 3, 0))
  const q = unequal.shape(Float64Array.of(4, 1, 2, 3, 4, 7))
  near(norm(p), 1)
  near(p[0], q[0])
  near(p[1], q[1])
  near(p[2], q[2])
  assert.ok(p[2] < 0)
  assert.throws(() => unequal.shape(new Float64Array(6)), RangeError)
  assert.throws(() => planarThreeBody([1, 0, 1]), RangeError)
})

const model = orbit()

test('one period closes, conserves energy and angular momentum, and follows one curve', () => {
  assert.ok(model.closure < 1e-10)
  const path = model.body(0)
  for (let j = 0; j <= 120; j++) {
    const u = j / 120,
      y = model.motion.evaluate(period * u)
    let energy = 0,
      angular = 0
    for (let i = 0; i < 3; i++) {
      const x = y[2 * i],
        b = y[2 * i + 1],
        vx = y[6 + 2 * i],
        vy = y[7 + 2 * i]
      const p = path.evaluate(period * ((u + 1 - i / 3) % 1))
      near(x, p[0])
      near(b, p[1])
      angular += (x * vy - b * vx) / 3
      energy += (vx * vx + vy * vy) / 6
      const k = (i + 1) % 3
      energy -= 1 / (9 * Math.hypot(x - y[2 * k], b - y[2 * k + 1]))
    }
    near(energy, -0.5)
    near(angular, 0)
    for (const k of [0, 1, 6, 7]) near(y[k] + y[k + 2] + y[k + 4], 0)
  }
})

test('six syzygies, each equatorial shape twice, counted once at the seam', () => {
  assert.deepEqual(
    model.crossings.map(e => e.middle),
    [2, 1, 0, 2, 1, 0],
  )
  model.crossings.forEach(({ t, middle }, i) => {
    near(t, period * (i / 6))
    const y = model.motion.evaluate(t)
    near(problem.area(y), 0)
    near(Math.hypot(y[2 * middle], y[2 * middle + 1]), 0)
    near(problem.shape(y)[2], 0)
    const slope = problem.syzygy.slope(t, y)
    assert.equal(Math.sign(slope), (-1) ** i)
    const moved = h => problem.area(y.map((v, k) => (k < 6 ? v + h * y[k + 6] : v)))
    near(slope, (moved(0.25) - moved(-0.25)) / 0.5)
  })
})

test('the second half of the shape curve reflects across the equator', () => {
  const read = player(model.motion)
  for (const u of [0.43, 0.11, 0.25, 0, 0.08, 0.5, 0.25]) {
    const first = model.shapes.evaluate(u * period)
    const { shape, state } = read((u + 0.5) * period)
    near(first[0], shape[0])
    near(first[1], shape[1])
    near(first[2], -shape[2])
    if (u === 0.25) assert.ok(first[2] < -0.6 && shape[2] > 0.6)
    assert.deepEqual(state, model.motion.evaluate((u + 0.5) * period))
    assert.deepEqual(shape, model.shapes.evaluate((u + 0.5) * period))
  }
})
