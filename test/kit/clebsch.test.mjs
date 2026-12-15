import test from 'node:test'
import assert from 'node:assert/strict'
import { field, gradient, seed, radius } from '../../demos/clebsch/cubic.ts'
import { solve } from '../../demos/clebsch/model.ts'

test('Clebsch seed and analytic differential', () => {
  assert.ok(Math.abs(field(...seed)) < 1e-12)
  const p = [0.35, -0.7, 0.25]
  for (const [i, g] of gradient(...p).entries()) {
    const sample = (h) => field(...p.map((x, j) => (i === j ? x + h : x)))
    assert.ok(Math.abs((sample(1e-5) - sample(-1e-5)) / 2e-5 - g) < 1e-7)
  }
})
for (const [method, levels] of [
  [0, [0.055, 0.04, 0.029]],
  [1, [23, 31, 41]],
]) {
  test((method ? 'Grid' : 'Atlas') + ' resolves the clipped cubic at all three resolutions', () => {
    let previous = Infinity
    for (const h of levels) {
      const m = solve(method, h)
      assert.equal(m.components, 1)
      assert.equal(m.chi, -5)
      assert.equal(m.loops.length, 1)
      assert.ok(m.rimError < 1e-10)
      assert.equal(m.flipped, 0)
      assert.ok(m.rms < previous)
      assert.ok(Math.abs(m.area - 10.54) < 0.03)
      previous = m.rms
      for (let k = 0; k < m.x.length; k += 3) {
        const p = m.x.subarray(k, k + 3)
        assert.ok(Math.hypot(...p) <= radius + 1e-10)
        assert.ok(Math.abs(field(...p)) / Math.hypot(...gradient(...p)) < 2e-11)
      }
    }
  })
}
