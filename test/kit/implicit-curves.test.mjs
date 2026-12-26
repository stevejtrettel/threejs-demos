import test from 'node:test'
import assert from 'node:assert/strict'
import { roots } from '../../demos/_shared/equations/roots.ts'
import {
  polynomial,
  local,
  slice,
  evaluate,
  intersections,
} from '../../demos/implicit-curves/model.ts'

test('count each distinct root once, including tangent and boundary cases', () => {
  assert.deepEqual(roots([1, 0, -2, 0, 1], 1), [-1, 1])
  assert.deepEqual(roots([1, -4, 6, -4, 1], 3), [1])
  assert.deepEqual(roots([0, 1, 0, 0, 0], 3), [0])
  assert.deepEqual(roots([1, 0, 1], 3), [])
  assert.deepEqual(slice(polynomial(0, 1), 0, false, 3.5), [-1, 3])
  for (const [a, count] of [
    [0.98, 4],
    [1, 3],
    [1.02, 2],
  ]) {
    const xs = slice(polynomial(1, a), 0, false, 1.95)
    assert.equal(xs.length, count)
    if (a === 1) assert.equal(xs[1], 0)
  }
})
test('local shader coefficients represent the same polynomial after pan and zoom', () => {
  for (let k = 0; k < 3; k++) {
    const p = polynomial(k, 0.9)
    const c = local(p, -1.15, 0.82, 0.02)
    for (let i = 0; i < 15; i++) {
      const x = Math.cos(i),
        y = Math.sin(i)
      const f = c.reduce((s, z, j) => s + z * x ** Math.floor(j / 5) * y ** (j % 5), 0)
      assert.ok(Math.abs(f - evaluate(p, -1.15 + 0.02 * x, 0.82 + 0.02 * y)) < 1e-12)
    }
  }
})
test('both rows of the shader atlas reconstruct zeros', () => {
  const n = 193,
    r = 2,
    cx = 0.1,
    cy = -0.3
  for (let k = 0; k < 3; k++) {
    const p = polynomial(k, 0.94)
    const data = intersections(p, cx, cy, r, n)
    for (let j = 0; j <= n; j++)
      for (let i = 0; i < 4; i++) {
        const h = r * ((2 * j) / n - 1)
        const x = data[4 * j + i],
          y = data[4 * (j + n + 1) + i]
        if (x !== 100) assert.ok(Math.abs(evaluate(p, cx + x * r, cy + h)) < 0.0001)
        if (y !== 100) assert.ok(Math.abs(evaluate(p, cx + h, cy + y * r)) < 0.0001)
      }
  }
})
