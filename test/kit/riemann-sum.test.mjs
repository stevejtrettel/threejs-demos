import assert from 'node:assert/strict'
import test from 'node:test'
import { partition, riemannSum, samplePoint } from 'kit/math'

const near = (a, b, tolerance = 1e-12) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`)

test('a partition shares its edges and ends exactly at the ends', () => {
  const parts = partition([-0.3, 0.7], 7)
  assert.equal(parts.length, 7)
  assert.equal(parts[0][0], -0.3)
  assert.equal(parts[6][1], 0.7)
  for (let i = 1; i < 7; i++) assert.equal(parts[i][0], parts[i - 1][1])
  for (const [l, r] of parts) near(r - l, 1 / 7)
  for (const n of [0, -1, 2.5, NaN]) assert.throws(() => partition([0, 1], n), RangeError)
  assert.throws(() => partition([0, Infinity], 3), RangeError)
})

test('edges that should be whole numbers are, so a step function is read on the correct side', () => {
  for (let n = 1; n < 400; n++) {
    const parts = partition([0, n], n)
    assert.deepEqual(
      parts.map(([left]) => left),
      Array.from({ length: n }, (_, i) => i),
    )
    assert.equal(riemannSum(Math.floor, parts, 'left'), (n * (n - 1)) / 2)
  }
  // The ends are exact also where dividing last would round them.
  for (let n = 1; n < 400; n++) {
    const parts = partition([Math.E, -0.1], n)
    assert.deepEqual([parts[0][0], parts[n - 1][1]], [Math.E, -0.1])
    assert.ok(parts.every(([left, right]) => right < left))
  }
})

test('a pole at the middle of a symmetric interval is found, not missed by rounding', () => {
  for (let n = 1; n < 200; n += 2) {
    assert.equal(samplePoint(partition([-1, 1], n)[(n - 1) / 2]), 0)
    assert.ok(!Number.isFinite(riemannSum(x => 1 / x, partition([-Math.PI, Math.PI], n))))
  }
})

test('sums of x² are the closed formulas', () => {
  const square = x => x * x
  for (const n of [1, 2, 10, 137]) {
    const parts = partition([0, 1], n)
    near(riemannSum(square, parts, 'left'), ((n - 1) * (2 * n - 1)) / (6 * n * n))
    near(riemannSum(square, parts, 'right'), ((n + 1) * (2 * n + 1)) / (6 * n * n))
    near(riemannSum(square, parts), 1 / 3 - 1 / (12 * n * n))
  }
})

test('parts may be unequal or run backward', () => {
  near(
    riemannSum(
      x => x,
      [
        [0, 1],
        [1, 4],
      ],
    ),
    8,
  )
  near(
    riemannSum(x => x, partition([4, 0], 5)),
    -8,
  )
  assert.equal(samplePoint([2, 4], 'right'), 4)
  assert.ok(Number.isNaN(riemannSum(Math.sqrt, partition([-1, 1], 4))))
})
