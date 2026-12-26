import test from 'node:test'
import assert from 'node:assert/strict'
import { fromDemo } from './demo-source.mjs'

/** The demo's moving chain, with its own copy of the state q and v. */
function chain(L) {
  const names = [
    'q',
    'v',
    'g4',
    'J',
    'constraints',
    'solveJJt',
    'project',
    'tangent',
    'norm6',
    'seed',
    'qPrev',
  ]
  const start = [...names, 'startJ', 'step']
  const page = {
    L,
    speed: 1,
    randomVelocity: () => assert.fail('the step gave up'),
  }
  return fromDemo('linkage-config-space', start, page)
}

/** Follow one geodesic for unit time in `steps` steps. */
function travel(L, steps, direction = [0.2, -0.9, 0.5, 0.3, -0.1, 0.6]) {
  const { q, v, seed, tangent, norm6, step, constraints } = chain(L)
  assert.ok(seed())
  v.set(direction)
  tangent(q, v)
  const length = norm6(v)
  v.forEach((x, k) => (v[k] = x / length))
  const from = q.slice()
  for (let i = 0; i < steps; i++) step(1 / steps)
  return { q, v, from, step, defect: constraints(q) }
}

const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))

for (const L of [1.7, 2.2, 3]) {
  test(`L = ${L}: halving the step divides the error by four`, () => {
    const reference = travel(L, 6400).q
    const errors = [50, 100, 200, 400].map(steps => distance(travel(L, steps).q, reference))
    for (let i = 1; i < errors.length; i++) {
      const order = Math.log2(errors[i - 1] / errors[i])
      assert.ok(Math.abs(order - 2) < 0.1, `order ${order}, errors ${errors}`)
    }
  })
}

test('the rods keep their length and the reversed motion returns', () => {
  const { q, v, from, step, defect } = travel(2.2, 250)
  assert.ok(defect < 1e-11)
  v.forEach((x, k) => (v[k] = -x))
  for (let i = 0; i < 250; i++) step(1 / 250)
  // Rescaling to constant speed keeps this from being exact.
  assert.ok(distance(q, from) < 1e-7, `returned within ${distance(q, from)}`)
})
