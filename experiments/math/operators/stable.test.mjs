import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, space, scalar } from 'kit/math/functions'
import { implicitPath } from './implicit.ts'
import { chartRoot, polygon } from './stable.ts'

const close = (a, b, t = 1e-13) => assert.ok(Math.abs(a - b) < t, a + ' vs ' + b)
test('the branch supplied to the implicit operator matters', () => {
  const residual = scalar(space('root and parameter', 2), (s, p) => s.square().sub(p))
  const solve = implicitPath(residual, 6)
  const x = Float64Array.of(1, 1, 0, 0, 0, 0, 0)
  const positive = solve(1, x),
    negative = solve(-1, x)
  close(positive.coefficients[2], -1 / 8)
  for (let i = 0; i <= 6; i++) {
    close(positive.coefficients[i], -negative.coefficients[i])
    close(positive.residual[i], 0)
  }
  assert.throws(() => solve(0.5, x), /Base point/)
  assert.throws(() => solve(0, new Float64Array(7)), /Ill-conditioned/)
})

test('marked mediant is the smaller root for a re-marked hex torus', () => {
  const p = polygon(1)
  assert.deepEqual(p.gaps[0].mediant, [2, 1])
  assert.deepEqual([...evaluate(p.marked, [3, 6, 3]).slice(0, 3)], [3, 3, 3])
  assert.deepEqual([...evaluate(p.marked, [3, 3, 3]).slice(0, 3)], [3, 3, 6])
})

test('hex areas and finite curvature match the sibling Arb fixtures to Float64 accuracy', () => {
  // stable-norm/results/hex-{bracket,hessian}-n8.json, rounded display values.
  const p = polygon(8)
  const { inner, outer, unresolved, certified } = p.areas(0, 0)
  assert.equal(certified, false)
  assert.equal(unresolved, 0)
  close(inner, 0.891803156802889113)
  close(outer, 0.891803166092585222)
  const along = p.prepareInnerSeries(6)
  for (const [a, b] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [0.4, -0.8],
  ]) {
    const { coefficients, root } = along(0, 0, a, b)
    close(root.coefficients[2], (5 * (a * a + b * b)) / 18)
    for (const error of root.residual) close(error, 0)
    close(coefficients[0], inner)
    close(coefficients[1], 0)
    close(2 * coefficients[2], 0.0256261156696509 * (a * a + b * b))
  }
})

test('ordered hex values coexist with a sign change in the finite Hessian', () => {
  let previous = { inner: 0, outer: Infinity }
  for (const n of [1, 2, 3, 4, 6, 8]) {
    const p = polygon(n),
      current = p.areas(0, 0)
    assert.ok(current.inner > previous.inner && current.outer < previous.outer)
    const c = p.prepareInnerSeries(2)(0, 0, 1, 0).coefficients[2]
    assert.equal(Math.sign(c), n === 1 ? -1 : 1)
    previous = current
  }
})

test('noncentral finite series predicts fresh chart and polygon evaluations', () => {
  const p = polygon(6)
  const { coefficients, root } = p.prepareInnerSeries(5)(0.12, -0.07, 0.7, 0.8)
  const h = 0.01
  const predict = (a) => a.reduceRight((v, x) => h * v + x, 0)
  close(predict(root.coefficients), chartRoot(0.127, -0.062))
  close(predict(coefficients), p.areas(0.127, -0.062).inner)
  assert.throws(() => p.areas(0.4, 0.2), RangeError)
})
