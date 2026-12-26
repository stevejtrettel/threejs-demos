import assert from 'node:assert/strict'
import test from 'node:test'
import { Dop853, EvaluationError, record, integrate } from 'kit/math'
import { RegularizedStepper, planarThreeBody } from 'kit/subjects/three-body'
import { pairProjection } from '../../kit/subjects/three-body/levi-civita-pair.ts'
import { chooseChart } from '../../kit/subjects/three-body/switching.ts'
import {
  fall,
  cursor,
  distance,
  closest,
  start,
  end,
  problem,
} from '../../demos/pythagorean/model.ts'

const opts = { rtol: 1e-13, atol: 1e-13 }
const initial = Float64Array.from(start)
const near = (x, y, eps) => assert.ok(Math.abs(x - y) < eps, x + ' vs ' + y)
const model = fall()

test('Burrau agrees with Cartesian dynamics and conserves energy', () => {
  const s = new RegularizedStepper(problem, opts)
  const a = integrate(s, start, { from: 0, to: 10 })
  const b = integrate(new Dop853(problem.system, opts), start, { from: 0, to: 10 })
  a.y.forEach((v, i) => near(v, b.y[i], 1e-8))
  assert.ok(a.stats.accepted < 0.6 * b.stats.accepted)
  const E = problem.energy(initial)
  near(E, -(12 / 5 + 15 / 4 + 20 / 3), 1e-14)
  near(problem.energy(model.motion.evaluate(end)), E, 1e-9)
  assert.equal(model.switches, 18)
  for (const { q } of model.samples) near(problem.energy(q), E, 1e-7)
})

test('all nine minima are resolved, pinned and stable under tighter tolerances', () => {
  const fine = fall(2e-14)
  assert.equal(model.passes.length, 9)
  assert.equal(fine.passes.length, 9)
  for (const [k, { t, d, pair }] of model.passes.entries()) {
    const q = model.motion.evaluate(t)
    assert.deepEqual(closest(q), pair)
    assert.deepEqual(pair, fine.passes[k].pair)
    near(t, fine.passes[k].t, 2e-9)
    near(d, fine.passes[k].d, 2e-10)
    assert.equal(model.samples[cursor(model.samples, t)].t, t)
    for (const dir of [-1, 1]) {
      const beforeOrAfter = model.motion.evaluate(t + dir * 0.05 * d ** 1.5)
      assert.ok(distance(beforeOrAfter, pair) > d)
    }
  }
  const tight = model.passes[6]
  near(tight.t, 15.82992027, 1e-8)
  near(tight.d, 0.000413825, 1e-9)
  assert.deepEqual(tight.pair, [1, 2])
})

test('presentation time is invertible with high resolution at the closest pass', () => {
  const { clock, samples, passes } = model
  let last = -1
  for (const { t, seconds } of samples) {
    assert.ok(seconds > last)
    near(clock.physical(seconds), t, 3e-14)
    last = seconds
  }
  const t = passes[6].t
  assert.ok(clock.at(t + 1e-5) - clock.at(t - 1e-5) > 1)
  assert.equal(clock.physical(0), 0)
  assert.equal(clock.physical(clock.duration), end)
})

test('switches have hysteresis, including when the nearest pair changes', () => {
  const q = Float64Array.of(0, 0, 0.15, 0, 0, 1)
  assert.equal(chooseChart(q, null), null)
  assert.deepEqual(chooseChart(q, [0, 1]), [0, 1])
  q[2] = 20
  assert.deepEqual(chooseChart(q, [0, 1]), [0, 2])
  assert.throws(
    () => new RegularizedStepper(problem, { ...opts, thresholds: { enter: 0.2, leave: 0.1 } }),
    RangeError,
  )
})

for (const sign of [1, -1])
  test('owned physical replay after reset, moving barycenter, direction ' + sign, () => {
    const s = new RegularizedStepper(problem, opts)
    const moving = initial.map((v, k) => v + [4, -2][k % 2] * (k < 6 ? 1 : 0.125))
    const from = 3,
      to = from + sign * 5
    const saved = record(s, moving, { from, to })
    assert.equal(saved.kind, 'complete')
    assert.ok(s.switches >= 4)
    const expected = []
    s.reset(from, moving, sign)
    while (s.t !== to) {
      assert.equal(s.step(to), 'ok')
      const out = new Float64Array(12)
      const t = s.tPrev + 0.42 * (s.t - s.tPrev)
      s.interpolate(t, out)
      expected.push([t, out], [s.t, s.y.slice()])
    }
    const evaluations = s.stats.evaluations
    assert.equal(evaluations, saved.stats.evaluations)
    s.reset(0, initial)
    assert.equal(s.step(1), 'ok')
    moving.fill(0)
    saved.y.fill(0)
    for (const [t, q] of expected.reverse()) {
      assert.deepEqual(saved.trajectory.evaluate(t), q)
      near((3 * q[0] + 4 * q[2] + 5 * q[4]) / 12, 4 + 0.5 * (t - from), 1e-11)
      near((3 * q[1] + 4 * q[3] + 5 * q[5]) / 12, -2 - 0.25 * (t - from), 1e-11)
    }
  })

test('inside a regularized leg, land, rewind and stop at an event in physical time', () => {
  const s = new RegularizedStepper(problem, opts)
  const t = model.passes[0].t
  const stopped = record(s, start, {
    from: 0,
    to: 3,
    events: [{ name: 'pass', g: x => x - t, terminal: true }],
  })
  assert.ok(stopped.endedBy)
  assert.deepEqual(s.lastChart, [1, 2])
  assert.equal(stopped.trajectory.reached, t)
  assert.throws(() => stopped.trajectory.evaluate(t + 1e-7), EvaluationError)
  assert.deepEqual(stopped.trajectory.evaluate(t), stopped.y)
  const landed = record(s, start, { from: 0, to: t })
  assert.equal(landed.t, t)
  assert.deepEqual(s.lastChart, [1, 2])
  landed.y.slice(0, 6).forEach((v, i) => near(v, stopped.y[i], 1e-10))
  s.rewind()
  assert.ok(s.t < t)
  assert.equal(s.step(t), 'ok')
  assert.equal(s.t, t)
})

test('an isolated head-on pair separates again with labels preserved', () => {
  const p = planarThreeBody([1, 1, 1])
  const s = new RegularizedStepper(p, opts)
  const y = Float64Array.of(-0.5, 0, 0.5, 0, 0, 2, 0, 0, 0, 0, 0, 0)
  const result = record(s, y, { from: 0, to: 2 })
  assert.equal(result.kind, 'complete')
  assert.ok(s.switches >= 2)
  near(p.energy(result.y), p.energy(y), 1e-10)
  for (const t of [0.1, 0.6, 0.9, 1.1, 1.9]) {
    const q = result.trajectory.evaluate(t)
    assert.ok(q[0] < 0 && q[2] > 0)
    near(q[0], -q[2], 1e-12)
    near(q[1], q[3], 1e-12)
  }
})

test('at z=0 the inverse map recovers positions alone without inventing velocities', () => {
  const map = pairProjection([1, 1, 1], [0, 1])
  const w = Float64Array.of(0, 0, 1, 0, 0, 3, 0, 0, 1)
  const q = new Float64Array(6)
  map.positions(w, q)
  q.forEach((v, i) => near(v, [0, -1, 0, -1, 0, 2][i], 1e-15))
  assert.throws(() => map.toCartesian(w, new Float64Array(12)), /Velocity undefined/)
})

test('chart bands follow accepted steps including the incoming chart at switches', () => {
  // The final step selects Cartesian for a next step outside this recording.
  assert.equal(model.legs.length, 18)
  assert.deepEqual(model.chartAt(end), [1, 2])
  assert.equal(model.legs.filter(l => l.pair).length, 9)
  const solver = new RegularizedStepper(problem, opts)
  solver.reset(0, initial)
  while (solver.t < end) {
    assert.equal(solver.step(end), 'ok')
    assert.deepEqual(model.chartAt((solver.tPrev + solver.t) / 2), solver.lastChart)
    assert.deepEqual(model.chartAt(solver.t), solver.lastChart)
  }
  assert.equal(model.chartAt(0), null)
  assert.deepEqual(model.chartAt(model.passes[6].t), [1, 2])
})
