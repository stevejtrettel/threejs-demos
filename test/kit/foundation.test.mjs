import assert from 'node:assert/strict'
import test from 'node:test'
import {
  add,
  coordinates,
  cross,
  distance,
  dot,
  interval,
  norm,
  normalize,
  scale,
  sub,
  chart,
  chartCurve,
  curve,
  lift,
  patch,
  surface,
  EvaluationError,
} from 'kit/math'
import { X, path, point } from './saddle.ts'

test('the workspace keeps implementation files private', async () => {
  await assert.rejects(import('kit/math/values.ts'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' })
  await assert.rejects(import('kit/three/sheet.ts'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' })
})

test('closed finite intervals and explicitly shared charts', () => {
  const I = interval(-1, 3)
  assert.ok(I.contains(-1) && I.contains(3))
  assert.ok(!I.contains(NaN) && !I.contains(4))
  for (const args of [
    [1, 1],
    [2, -1],
    [0, Infinity],
    [NaN, 0],
  ]) {
    assert.throws(() => interval(...args), RangeError)
  }
  const s = [-1, 1]
  const D = chart(I, s)
  s[1] = 100
  assert.ok(!D.contains(0, 2))
  assert.equal(D.u, I)
})

test('points are lists in any dimension', () => {
  const p = [1, 2, 2]
  assert.deepEqual(add(p, [1, 0, -1]), [2, 2, 1])
  assert.deepEqual(sub(p, p), [0, 0, 0])
  assert.deepEqual(scale(3, [1, 2]), [3, 6])
  assert.deepEqual(p, [1, 2, 2])
  assert.equal(norm(p), 3)
  assert.equal(distance([1, 0, 0, 0], [0, 1, 1, 1]), 2)
  assert.deepEqual(normalize([0, 3, 4]), [0, 0.6, 0.8])
  const n = cross(p, [0, 1, 0])
  assert.deepEqual([dot(n, p), dot(n, [0, 1, 0])], [0, 0])
  assert.deepEqual(cross([1, 0, 0], [0, 1, 0]), [0, 0, 1])
  assert.throws(() => add(p, [1, 2]), /3 coordinates with 2/)
  assert.throws(() => normalize([0, 0, 0]), RangeError)
})

test('a list, a typed array and an object with coordinates give one point', () => {
  for (const p of [[1, 2, 3], Float64Array.of(1, 2, 3), { x: 1, y: 2, z: 3 }]) {
    assert.deepEqual(coordinates(p), [1, 2, 3])
    assert.deepEqual(surface(X.domain, () => p).evaluate(0, 0), [1, 2, 3])
    assert.deepEqual(curve([0, 1], () => p).evaluate(0), [1, 2, 3])
  }
  for (const q of [[1, 0.5], Float64Array.of(1, 0.5), { x: 1, y: 0.5 }]) {
    assert.deepEqual(
      lift(X, { domain: interval(0, 1), evaluate: () => q }).evaluate(0),
      [1, 0.5, 0.5],
    )
  }
})

test('a curve and a surface may lie in the three-sphere', () => {
  const clifford = patch(X.domain, 4, (u, v) => [
    Math.cos(u) * Math.SQRT1_2,
    Math.sin(u) * Math.SQRT1_2,
    Math.cos(v) * Math.SQRT1_2,
    Math.sin(v) * Math.SQRT1_2,
  ])
  const c = lift(
    clifford,
    curve([-1, 1], t => [t, t]),
  )
  assert.equal(c.evaluate(0.3).length, 4)
  assert.ok(Math.abs(norm(c.evaluate(0.3)) - 1) < 1e-15)
})

test('the lifted parabola agrees with its formula off the grid', () => {
  assert.deepEqual(point, [0.5, 0.5, 0.25])
  assert.deepEqual(path.evaluate(-0.25), [-0.25, -0.25, 0.0625])
  assert.throws(() => path.evaluate(1.1), EvaluationError)
  assert.throws(() => X.evaluate(0, 2), EvaluationError)
})

test('same chart, two lifts and one coordinate path', () => {
  const D = X.domain
  const floor = surface(D, (u, v) => [u, v, 0])
  const c = chartCurve(D.u, D, u => [u, 0.5])
  assert.equal(lift(X, c).evaluate(2)[2], 1)
  assert.equal(lift(floor, c).evaluate(2)[2], 0)
  const other = surface(D.u, D.v, (u, v) => [u, v, 0])
  assert.throws(() => lift(other, c), /different charts/)
  assert.throws(() => chartCurve(D.u, D, t => [t, 3]).evaluate(0), /outside/)
  assert.throws(
    () =>
      lift(
        X,
        curve(D.u, t => [t, 3]),
      ).evaluate(0),
    /outside/,
  )
})

test('rules are lazy and returned points survive callback reuse', () => {
  let calls = 0
  const v = [0, 0, 0]
  const Y = surface(X.domain, (u, _) => {
    calls++
    v[0] = u
    return v
  })
  const c = curve([-1, 1], t => {
    calls++
    return [t, t * t]
  })
  const l = lift(Y, c)
  assert.equal(calls, 0)
  const p = l.evaluate(-1)
  assert.equal(calls, 2)
  assert.equal(l.evaluate(1)[0], 1)
  assert.equal(p[0], -1)
  assert.notEqual(p, v)
})

test('runtime shape checks cover untyped callbacks', () => {
  const c = curve([-1, 1], t => (t < 0 ? [t, t] : [t, t, t]))
  c.evaluate(-1)
  assert.throws(() => c.evaluate(0), TypeError)
  assert.throws(() => surface(X.domain, () => [1, 2]).evaluate(0, 0), TypeError)
  assert.throws(() => surface(X.domain, () => [1, NaN, 2]).evaluate(0, 0), /nonfinite/)
})

test('unimplemented chart and derivative options cannot silently change the problem', () => {
  assert.throws(() => chart([0, 1], [0, 1], { periodic: [true, true] }), TypeError)
  assert.throws(() => surface(X.domain, () => [0, 0, 0], { normal: () => [0, 1, 0] }), TypeError)
})

test('a free space curve cannot be lifted as a chart path', () => {
  const c = curve([0, 1], t => [1, t, t * t])
  assert.deepEqual(c.evaluate(0.5), [1, 0.5, 0.25])
  assert.throws(() => lift(X, c).evaluate(0.5), /two coordinates/)
})
