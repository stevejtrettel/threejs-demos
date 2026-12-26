import test from 'node:test'
import assert from 'node:assert/strict'
import { clock, reference } from '../../demos/lorenz/model.ts'

test('fixed-step clock gives the same step count across frame rates and resets', () => {
  for (const hz of [30, 60, 90, 120, 144]) {
    const timer = clock()
    let n = 0
    for (let i = 0; i < hz * 3; i++) n += timer.consume(1 / hz, 0.7)
    assert.equal(n, 420)
    timer.consume(0.004, 1)
    timer.reset()
    assert.equal(timer.consume(0.001, 1), 0)
    assert.equal(timer.consume(10, 1), 20)
  }
})
test('Lorenz reference respects symmetry and equilibria', () => {
  const r = Math.sqrt(72)
  const fixed = reference([r, r, 27], 28, 1)
  assert.ok(Math.hypot(fixed[0] - r, fixed[1] - r, fixed[2] - 27) < 1e-10)
  const a = reference([2, 5, 11], 28, 0.25),
    b = reference([-2, -5, 11], 28, 0.25)
  assert.ok(Math.hypot(a[0] + b[0], a[1] + b[1], a[2] - b[2]) < 1e-10)
})
