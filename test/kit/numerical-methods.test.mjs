import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, backward, grids, symbol } from '../../demos/numerical-methods/model.ts'
test('implicit heat step solves the tridiagonal equations', () => {
  const a = Float64Array.of(0, 0.5, 1, 0.3, 0),
    b = new Float64Array(5)
  backward(a, b, b.slice(), 4)
  for (let i = 1; i < 4; i++)
    assert.ok(Math.abs(9 * b[i] - 4 * (b[i - 1] + b[i + 1]) - a[i]) < 1e-12)
})
test('unstable forward heat and stable backward heat', () => {
  const result = compare(0, 128, 0.01, 0.8, 9)
  assert.ok(result.errorA > 1 && result.errorB < 0.005)
  assert.equal(symbol(0, 0.5, 0).at(-1), -1)
})
test('matched-time errors approach second order', () => {
  for (let k = 0; k < 3; k++) {
    const errors = grids.map(n => compare(k, n, [0.003, 0.1, 0.002][k], 0.4, 6).errorB)
    const ratio = errors[2] / errors[3]
    assert.ok(ratio > 3.8 && ratio < 4.2, errors.join(' '))
  }
  assert.ok(compare(1, 32, 0.6, 1, 8).errorB < 1e-12)
})
