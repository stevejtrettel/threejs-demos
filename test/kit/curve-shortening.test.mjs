import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, advance, measure, evolve } from '../../demos/curve-shortening/model.ts'

test('cyclic elimination satisfies both frozen metric equations including the closing edge', () => {
  for (const n of [4, 5, 63, 256]) {
    const x = sample('Peanut', n, 0.55),
      dt = 0.02,
      y = advance(x, dt)
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n,
        b = (i + 1) % n
      const edge = j => Math.hypot(x[2 * i] - x[2 * j], x[2 * i + 1] - x[2 * j + 1])
      const mass = (edge(a) ** 2 + edge(b) ** 2) / 2
      for (let k = 0; k < 2; k++) {
        const r =
          mass * (y[2 * i + k] - x[2 * i + k]) -
          dt * (y[2 * a + k] + y[2 * b + k] - 2 * y[2 * i + k])
        assert.ok(Math.abs(r) < 1e-14)
      }
    }
  }
})

test('circle time refinement and signed circumcircle curvature', () => {
  const c = measure(sample('Circle', 128, 0.65))
  assert.ok(c.curvature.every(k => Math.abs(k - 1) < 1e-10))
  const error = steps => Math.abs(evolve('Circle', 128, 0, steps).at(-1).x[0] - 0.2)
  const e = error(480)
  assert.ok(e < 0.00005 && e < 0.28 * error(240))
})

test('oval converges against the exact implicit equation independently of vertex labels', () => {
  const residual = n => {
    let worst = 0
    for (const { x, time } of evolve('Angenent oval', n)) {
      for (let i = 0; i < x.length; i += 2)
        worst = Math.max(worst, Math.abs(Math.cos(x[i]) - Math.exp(time - 3) * Math.cosh(x[i + 1])))
    }
    return worst
  }
  const fine = residual(512)
  assert.ok(fine < 0.00016 && fine < 0.2 * residual(128))
})

for (const shape of ['Trefoil bloom', 'Peanut'])
  test(shape + ' shortens, loses concavities and obeys the area law', () => {
    for (const skew of [0, 0.65]) {
      const frames = evolve(shape, 512, skew)
      assert.ok(Math.min(...frames[0].curvature) < 0)
      assert.ok(Math.min(...frames.at(-1).curvature) > 0)
      assert.ok(frames.at(-1).roundness > 0.999)
      frames.forEach((f, i) => {
        if (i) assert.ok(f.length < frames[i - 1].length)
        assert.ok(Math.abs(f.areaError) < 0.001)
        assert.ok(f.spacing < 6)
      })
    }
  })
