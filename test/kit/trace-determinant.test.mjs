import assert from 'node:assert/strict'
import test from 'node:test'
import {
  eigenlines,
  flow,
  kindOf,
  matrix,
  snapped,
  streaks,
  toured,
} from '../../demos/trace-determinant/model.ts'

const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const spots = [
  [-1, 3],
  [0, 2],
  [2, 1],
  [3, 1],
  [1, -2],
  [-2, 0],
  [0, 0],
  [-3, 2.25],
]
const times = ([[a, b], [c, d]], [x, y]) => [a * x + b * y, c * x + d * y]

test('The matrix has the trace and the determinant, and its flow solves the equation', () => {
  for (const at of spots) {
    const A = matrix(at)
    close(A[0][0] + A[1][1], at[0])
    close(A[0][0] * A[1][1] - A[0][1] * A[1][0], at[1])
    const x = [0.7, -0.4]
    const h = 1e-5
    const [before, now, after] = [0.6 - h, 0.6, 0.6 + h].map(t => flow(at, t)(x))
    times(A, now).forEach((v, i) => close((after[i] - before[i]) / (2 * h), v, 1e-7))
    flow(at, 0)(x).forEach((c, i) => close(c, x[i]))
    for (const [u, v] of eigenlines(at)) {
      const [p, q] = times(A, [u, v])
      close(p * v - q * u, 0)
    }
  }
})

test('Each region has its name, and a border that is close is found', () => {
  const kinds = spots.map(kindOf)
  assert.deepEqual(kinds, [
    'Spiral sink',
    'Center',
    'Improper source',
    'Nodal source',
    'Saddle',
    'Attracting line',
    'Shear',
    'Improper sink',
  ])
  assert.equal(kindOf(snapped([0.1, 2])), 'Center')
  assert.equal(kindOf(snapped([2.02, 1.0])), 'Improper source')
  assert.equal(kindOf(snapped([-2, 0.05])), 'Attracting line')
  assert.deepEqual(snapped([1, 3]), [1, 3])
})

test('The tour visits every region, from wherever it starts', () => {
  let at = [0.2, 1]
  const seen = new Set()
  for (let i = 0; i < 1600; i++) {
    at = toured(at, 0.05)
    seen.add(kindOf(at))
  }
  for (const kind of ['Spiral sink', 'Spiral source', 'Nodal sink', 'Nodal source', 'Saddle'])
    assert.ok(seen.has(kind), kind)
})

test('The streaks are pieces of trajectories, and the same at the same time', () => {
  const at = [0.4, 2]
  const groups = streaks(at, 5, [3, 2], 300)
  assert.deepEqual(groups, streaks(at, 5, [3, 2], 300))
  assert.ok(groups.flat().length > 200)
  // Moving on by the time between two points of a piece takes one to the other.
  const step = (0.55 * 0.16) / 3
  for (const [head, next] of groups[2].slice(0, 20)) {
    flow(at, step)(next).forEach((c, i) => close(c, head[i]))
  }
})
