import test from 'node:test'
import assert from 'node:assert/strict'
import { gyroid, gyroidHessian } from '../../demos/clebsch/gyroid.ts'
import { solve } from '../../demos/clebsch/model.ts'

test('Confining potential and gyroid have consistent first and second derivatives', () => {
  for (const p of [
    [0, 0, 0],
    [0.52, -0.31, 0.91],
    [-0.65, 0.76, 0.29],
  ]) {
    const [, g] = gyroid(p)[0],
      H = gyroidHessian(p)
    for (let i = 0; i < 3; i++) {
      const sample = (t) => gyroid(p.map((x, j) => (i === j ? x + t : x)))[0]
      const [a, u] = sample(1e-6),
        [b, v] = sample(-1e-6)
      assert.ok(Math.abs((a - b) / 2e-6 - g[i]) < 1e-7)
      for (let j = 0; j < 3; j++) assert.ok(Math.abs((u[j] - v[j]) / 2e-6 - H[i][j]) < 1e-7)
    }
  }
})
test('A single adaptive atlas closes all 36 handles of the gyroid garden', () => {
  const m = solve(5, 0.05)
  assert.equal(m.components, 1)
  assert.equal(m.chi, -70)
  assert.equal(m.loops.length, 0)
  assert.equal(m.poor, 0)
  assert.equal(m.flipped, 0)
  assert.ok(m.rms < 0.0015 && m.worst < 0.007)
  for (let i = 0; i < m.x.length; i += 3) {
    const [f, g] = gyroid(m.x.subarray(i, i + 3))[0]
    assert.ok(Math.abs(f) / Math.hypot(...g) < 2e-11)
  }
})
