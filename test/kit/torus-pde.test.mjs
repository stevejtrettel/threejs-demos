import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, metric, n, step } from '../../demos/torus-pde/model.ts'
test('heat preserves surface area integral and constants', () => {
  const w = metric(),
    a = initial(0)
  const mass = (u) => u.reduce((s, x, i) => s + (i % 2 ? 0 : x * w[4 * Math.floor(i / (2 * n)) + 3]), 0)
  assert.ok(Math.abs(mass(step(a, w, 0)) - mass(a)) < 1e-4)
  a.fill(0.25)
  assert.deepEqual(step(a, w, 0), a)
})
