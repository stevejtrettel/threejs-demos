import test from 'node:test'
import assert from 'node:assert/strict'
import { sampler, shapes, weights } from '../../demos/particles/model.ts'

test('particle counts extend a reproducible prefix in every distribution', () => {
  for (const shape of shapes) {
    const a = new Float32Array(4096),
      b = new Float32Array(4096)
    const generate = sampler(shape)
    generate(a, 100)
    const prefix = a.slice(0, 400)
    generate(a, 1024)
    sampler(shape)(b, 1024)
    assert.deepEqual(prefix, a.slice(0, 400))
    assert.deepEqual(a, b)
    assert.ok(a.every((x, i) => Number.isFinite(x) && (i % 4 !== 3 || (x >= 0 && x <= 1))))
  }
})

test('orthographic shell and ball have expected mean squared projected radii', () => {
  const count = 50000,
    data = new Float32Array(4 * count)
  for (const shape of ['Shell', 'Ball']) {
    sampler(shape)(data, count)
    let sum = 0
    for (let i = 0; i < data.length; i += 4) {
      const r2 = data[i] ** 2 + data[i + 1] ** 2
      sum += r2
      const radius = Math.sqrt(r2 + data[i + 2] ** 2)
      assert.ok(radius <= 1.000001 && (shape === 'Ball' || radius > 0.999999))
    }
    assert.ok(Math.abs(sum / count - (shape === 'Shell' ? 2 / 3 : 2 / 5)) < 0.005)
  }
})

test('separable density filter has unit mass, no drift and approximately two-bin sigma', () => {
  assert.ok(Math.abs(weights.reduce((a, b) => a + b) - 1) < 1e-12)
  assert.deepEqual(weights, [...weights].reverse())
  const variance = weights.reduce((s, w, i) => s + w * (i - 6) ** 2, 0)
  assert.ok(Math.abs(Math.sqrt(variance) - 2) < 0.02)
})
