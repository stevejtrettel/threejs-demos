import test from 'node:test'
import assert from 'node:assert/strict'
import { Dop853, EvaluationError, record, integrate } from 'kit/math'

const fixed = { rtol: 0, atol: 0, fixedStep: true }
const oscillator = {
  dimension: 2,
  rhs(_t, y, out) {
    out[0] = y[1]
    out[1] = -y[0]
  },
}
for (const sign of [1, -1])
  test('recording vs live interpolator, direction ' + sign, () => {
    let calls = 0
    const s = new Dop853(
      {
        dimension: 2,
        rhs(...args) {
          calls++
          oscillator.rhs(...args)
        },
      },
      { rtol: 1e-12, atol: 1e-12 },
    )
    const y0 = Float64Array.of(1, 0),
      from = 0.75,
      to = from + sign * 9
    const events = [{ name: 'axis', g: (_t, y) => y[0] }]
    const baseline = integrate(s, y0, { from, to, events })
    const expected = []
    s.reset(from, y0, sign)
    while (s.t !== to) {
      assert.equal(s.step(to), 'ok')
      for (const t of [s.tPrev, s.tPrev + 0.314 * (s.t - s.tPrev), s.t]) {
        const state = new Float64Array(2)
        s.interpolate(t, state)
        expected.push([t, state])
      }
    }
    const sampleAt = [from, from + sign * 0.02, to, to]
    const run = record(s, y0, { from, to, events, sampleAt })
    const path = run.trajectory
    assert.equal(path.from, from)
    assert.equal(path.reached, to)
    assert.equal(path.domain.a, Math.min(from, to))
    assert.equal(path.domain.b, Math.max(from, to))
    assert.equal(path.steps, baseline.stats.accepted)
    assert.equal(path.byteLength, (9 * path.steps + 1) * 2 * 8)
    assert.deepEqual(run.y, baseline.y)
    assert.deepEqual(run.events, baseline.events)
    for (const e of run.events) assert.deepEqual(path.evaluate(e.t), e.y)
    sampleAt.forEach((t, i) =>
      assert.deepEqual(path.evaluate(t), run.values.slice(2 * i, 2 * i + 2)),
    )
    s.reset(0, Float64Array.of(5, 9))
    assert.equal(s.step(), 'ok')
    run.y.fill(0)
    run.values.fill(0)
    y0.fill(0)
    path.evaluate(from).fill(8)
    const before = calls
    for (const [t, state] of expected.reverse()) {
      const out = new Float64Array(2)
      path.evaluateInto(out, t)
      assert.deepEqual(out, state)
    }
    assert.equal(calls, before)
    assert.throws(() => path.evaluate(from - sign), EvaluationError)
    assert.throws(() => path.evaluate(to + sign), EvaluationError)
    assert.throws(() => path.evaluateInto(new Float64Array(3), from), RangeError)
  })

test('an event trims the domain without stretching the polynomial', () => {
  const s = new Dop853(oscillator, fixed)
  const opts = {
    from: 1,
    to: 0,
    initialStep: 1,
    events: [{ name: 'stop', g: t => t - 0.4, terminal: true }],
  }
  const result = record(s, [1, 0], opts)
  assert.equal(result.status, 'event')
  const path = result.trajectory
  assert.equal(path.domain.a, 0.4)
  assert.deepEqual(path.evaluate(0.4), result.events[0].y)
  const tmp = new Float64Array(2)
  s.interpolate(0.6, tmp)
  assert.deepEqual(path.evaluate(0.6), tmp)
  assert.throws(() => path.evaluate(0.3), EvaluationError)
})

test('a failed run owns only accepted steps, a single point has no curve', () => {
  const s = new Dop853(oscillator, fixed)
  const options = { from: 0, to: 1, initialStep: 0.125 }
  const run = record(s, [0, 1], { ...options, maxSteps: 3 })
  assert.equal(run.status, 'tooManySteps')
  assert.equal(run.trajectory.reached, 0.375)
  assert.deepEqual(run.trajectory.evaluate(0.375), run.y)
  assert.equal(record(s, [0, 1], { ...options, maxSteps: 0 }).trajectory, undefined)
  assert.equal(record(s, [0, 1], { ...options, to: 0 }).trajectory, undefined)
  assert.throws(() => record({}, [1], options), TypeError)
  assert.throws(() => s.captureStep())
})

test('recording opts in to dense work, solve keeps the endpoint-only cost', () => {
  const s = new Dop853(oscillator, fixed)
  const options = { from: 0, to: 1, initialStep: 0.25 }
  const run = integrate(s, [0, 1], options)
  assert.ok(!('trajectory' in run))
  const saved = record(s, [0, 1], options)
  assert.equal(saved.stats.evaluations, run.stats.evaluations + 3 * run.stats.accepted)
  assert.equal(
    saved.stats.evaluations,
    record(s, [0, 1], { ...options, sampleAt: [0.1, 0.3, 0.52, 0.87] }).stats.evaluations,
  )
})

test('a nonfinite dense-only stage cannot produce a successful recording', () => {
  // DOP853 samples t = 0.1 in stage 14, after the first full step.
  const s = new Dop853(
    {
      dimension: 1,
      rhs(t, _y, out) {
        out[0] = t === 0.1 ? NaN : 1
      },
    },
    fixed,
  )
  const options = { from: 0, to: 1, initialStep: 1 }
  assert.equal(integrate(s, [0], options).status, 'ok')
  assert.throws(
    () => record(s, [0], options),
    e => e instanceof EvaluationError && e.problem.kind === 'nonfinite',
  )
})
