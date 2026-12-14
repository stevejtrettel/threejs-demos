import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, step, n, recipes } from '../../demos/gray-scott/model.ts'
test('reaction exchanges material and periodic diffusion preserves the total', () => {
  const a = seed(),
    b = new Float32Array(a.length)
  step(a, b, 0, 0)
  const sum = (x) => x.reduce((s, v) => s + v, 0)
  assert.ok(Math.abs(sum(b) - sum(a)) < 0.001)
})
test('each recipe keeps both species finite and nonnegative', () => {
  for (const r of recipes) {
    const a = seed(),
      b = new Float32Array(2 * n * n)
    for (let j = 0; j < 40; j++) {
      step(a, b, r.feed, r.kill)
      step(b, a, r.feed, r.kill)
    }
    assert.ok(a.every((v) => v >= 0 && v < 1.01))
  }
})
