import assert from 'node:assert/strict'
import test from 'node:test'
import {
  R2,
  R3,
  Vec2,
  Vec3,
  chart,
  chartCurve,
  curve,
  interval,
  lift,
  patchInto,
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

test('views respect offsets in subarrays and arithmetic produces independent values', () => {
  const a = new Float64Array(9).fill(-1)
  const v = Vec3.view(a.subarray(2), 1)
  X.evaluateInto(v, 2, -1)
  assert.deepEqual([...a], [-1, -1, -1, 2, -1, -2, -1, -1, -1])
  const copy = R3.copy(v)
  v.y = 12
  assert.equal(a[4], 12)
  assert.deepEqual([...copy.buffer], [2, -1, -2])
  const w = R2.view(a, 3)
  const q = w.add(new Vec2(-1, 1)).scale(2).sub(w)
  assert.deepEqual([q.x, q.y], [0, 14])
  assert.deepEqual([w.x, w.y], [2, 12])
  for (const i of [-1, 0.5, NaN, 7]) assert.throws(() => Vec3.view(a, i), RangeError)
})

test('the lifted parabola agrees with its formula off the grid', () => {
  assert.deepEqual([...point.buffer], [0.5, 0.5, 0.25])
  const q = R3.create()
  path.evaluateInto(q, -0.25)
  assert.deepEqual([...q.buffer], [-0.25, -0.25, 0.0625])
  assert.throws(() => path.evaluate(1.1), EvaluationError)
  assert.throws(() => X.evaluate(0, 2), EvaluationError)
})

test('same chart, two lifts and one coordinate path', () => {
  const D = X.domain
  const floor = surface(D, (u, v) => [u, v, 0])
  const c = chartCurve(D.u, D, u => [u, 0.5])
  assert.equal(lift(X, c).evaluate(2).z, 1)
  assert.equal(lift(floor, c).evaluate(2).z, 0)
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
  const v = R3.create()
  const Y = surface(X.domain, (u, _) => {
    calls++
    v.x = u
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
  assert.equal(l.evaluate(1).x, 1)
  assert.equal(p.x, -1)
  assert.notEqual(p.buffer, v.buffer)
})

test('runtime shape checks cover untyped callbacks and output buffers', () => {
  const c = curve([-1, 1], t => (t < 0 ? [t, t] : [t, t, t]))
  c.evaluate(-1)
  assert.throws(() => c.evaluate(0), TypeError)
  assert.throws(() => surface(X.domain, () => [1, 2]).evaluate(0, 0), TypeError)
  assert.throws(() => X.evaluateInto(R2.create(), 0, 0), RangeError)
  const writer = patchInto(X.domain, R3, out => {
    out.y = 0
  })
  assert.throws(() => writer.evaluateInto(new Vec3(1, 2, 3), 0, 0), /nonfinite/)
})

test('unimplemented chart and derivative options cannot silently change the problem', () => {
  assert.throws(() => chart([0, 1], [0, 1], { periodic: [true, true] }), TypeError)
  assert.throws(() => surface(X.domain, () => [0, 0, 0], { normal: () => [0, 1, 0] }), TypeError)
})

test('a free space curve writes a caller-owned view and cannot be lifted as a chart path', () => {
  const c = curve([0, 1], t => [1, t, t * t])
  const a = new Float64Array(5).fill(-1)
  c.evaluateInto(Vec3.view(a, 1), 0.5)
  assert.deepEqual([...a], [-1, 1, 0.5, 0.25, -1])
  assert.throws(() => lift(X, c).evaluate(0.5), /two coordinates/)
})
