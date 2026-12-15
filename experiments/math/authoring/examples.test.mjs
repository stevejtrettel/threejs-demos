import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, formula, jet, linearize, real, series, compose, scalar, partial } from 'kit/math/functions'
import { examples, inspect, curvedPaths, mixedPartials, peakSensitivity } from './examples.ts'
import { experiment } from '../operators/author.ts'
import { fifthMaximum } from '../operators/maximum.ts'
import { innerArea, polygon } from '../operators/stable.ts'
import { kepler } from '../autodiff/examples.ts'

function near(a, b, tol = 1e-9) {
  assert.ok(Math.abs(a - b) < tol * Math.max(1, Math.abs(b)), a + ' vs ' + b)
}

test('one set of authoring calls, with independent pairing and value checks', () => {
  for (const [, f, x, v] of examples()) {
    const { value, slope, covector, prediction } = inspect(f, x, v)
    near(
      covector.reduce((sum, c, i) => sum + c * v[i], 0),
      slope,
    )
    near(value, evaluate(f, x)[0])
    const J = series(f, x, v, 4)
    near(J.partial(1)[0], slope)
    near(
      prediction,
      evaluate(
        f,
        Array.from(x, (u, i) => u + 0.001 * v[i]),
      )[0],
      2e-8,
    )
  }
  const { intrinsic, coordinateLine } = curvedPaths()
  near(intrinsic.partial(1)[0], coordinateLine.partial(1)[0])
  near(intrinsic.partial(2)[0], -0.875)
  near(coordinateLine.partial(2)[0], Math.sqrt(3) - 0.5)
  assert.deepEqual(mixedPartials(), { derivative: 2, coefficient: 0.5 })
})

test('Kepler residual composed with solver recovers M through degree six', () => {
  const M = compose(
    scalar(kepler.target, (E, e) => E.sub(e.mul(E.sin()))),
    kepler,
  )
  const J = jet(M, [0.5, 0.2], 6)
  for (let a = 0; a <= 6; a++)
    for (let b = 0; a + b <= 6; b++)
      near(J.partial(a, b)[0], b === 0 && a === 0 ? 0.5 : b === 0 && a === 1 ? 1 : 0)
})

test('fifth moving peak jets match closed-form two-body controls', () => {
  const F = fifthMaximum()
  const oracle = formula(real, F.peak.target, (s) => {
    const a = s.constant(2).sub(s.square()).reciprocal()
    return [a.mul(a.sqrt()).mul(9 * Math.PI), a.mul(2).sub(1).square().mul(0.5)]
  })
  const J = jet(F.peak, [1.1], 6),
    ref = jet(oracle, [1.1], 6)
  assert.equal(F.integrations(), 2)
  for (let i = 0; i <= 6; i++)
    for (const j of [0, 1]) near(J.coefficient(i)[j], ref.coefficient(i)[j], i < 4 ? 2e-9 : 2e-7)
  const speed = scalar(real, (t) => t.square().add(t).add(1.1))
  const moved = jet(compose(F.peak, speed), [0], 4)
  near(moved.partial(2)[0], ref.partial(2)[0] + 2 * ref.partial(1)[0])
  assert.throws(() => jet(fifthMaximum({ horizon: 1 }).peak, [1.1], 3), /Unresolved/)
  assert.throws(() => jet(F.peak, [1.1], 7), /order six/)
})

test('one base solve plus one per order for a discrete sensor', () => {
  const { grid, reading, response } = experiment(16)
  const J = jet(reading, [0.4], 4)
  assert.equal(grid.stats().solves, 5)
  near(J.partial(1)[0], linearize(reading, [0.4]).pull([1])[0])
  near(J.atOffset([0.05])[0], response(0.45), 1e-10)
  near(J.partial(2)[0], (response.linearize(0.401).push(1) - response.linearize(0.399).push(1)) / 0.002)
  const fields = grid.solveSeries(
    4,
    (_x, _y, out) => {
      out.fill(0)
      out[0] = out[1] = 1
    },
    () => 1,
  )
  fields.forEach((u, i) => near(u(0.3, 0.6), (-1) ** i * fields[0](0.3, 0.6)))
})

test('full stable-norm polygon jet agrees with the independent length recurrence', () => {
  const P = polygon(8),
    along = P.prepareInnerSeries(6)
  for (const [a, b] of [
    [0, 0],
    [0.12, -0.07],
  ]) {
    const J = jet(innerArea(8, a, b), [a, b], 6)
    for (const [u, v] of [
      [1, 0],
      [0, 1],
      [0.4, -0.8],
    ]) {
      const { coefficients } = along(a, b, u, v)
      for (let i = 0; i <= 6; i++) {
        let value = 0
        for (let j = 0; j <= i; j++) value += J.coefficient(j, i - j)[0] * u ** j * v ** (i - j)
        near(value, coefficients[i])
      }
    }
  }
})

test('differentiate the event map, take a ratio, differentiate again', () => {
  const { slope, change, integrations } = peakSensitivity()
  const x = [1.1]
  const oracle = scalar(real, (s) => {
    const u = s.square()
    return u.div(s.constant(2).sub(u).sqrt()).mul(4 / (27 * Math.PI))
  })
  assert.equal(integrations(), 0)
  const J = jet(slope, x, 5)
  const ref = jet(oracle, x, 5)
  assert.equal(integrations(), 2)
  for (let k = 0; k <= 5; k++) near(J.partial(k)[0], ref.partial(k)[0], k < 3 ? 2e-9 : 2e-6)
  near(evaluate(change, x)[0], ref.partial(1)[0])
  assert.equal(integrations(), 4)
  assert.throws(() => jet(slope, x, 6), /order six/)
})

test('a sensor derivative is a composable map, even along a stationary input curve', () => {
  const { reading, grid } = experiment(16)
  const rate = partial(reading, 0)
  const path = scalar(real, (t) => t.square().add(0.4))
  const J = jet(compose(rate, path), [0], 4)
  assert.equal(grid.stats().solves, 6)
  const ref = jet(reading, [0.4], 3)
  near(J.value[0], ref.partial(1)[0])
  near(J.partial(1)[0], 0)
  near(J.partial(2)[0], 2 * ref.partial(2)[0])
  near(J.coefficient(4)[0], ref.partial(3)[0] / 2)
})
