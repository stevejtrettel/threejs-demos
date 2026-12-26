import test from 'node:test'
import assert from 'node:assert/strict'
import { diffuse, dt, initial, kappa, n, r } from '../../demos/heat/model.ts'
const total = a => a.reduce((x, y) => x + y, 0)
for (const edge of ['Cold', 'Insulated', 'Periodic'])
  test('heat balance at ' + edge + ' edges', () => {
    const a = initial('Edge'),
      b = new Float32Array(a.length),
      before = total(a)
    for (let i = 0; i < 64; i++) {
      diffuse(a, b, edge)
      diffuse(b, a, edge)
    }
    assert.ok(a.every(t => t >= 0 && t <= 1))
    if (edge === 'Cold') assert.ok(total(a) < 0.9 * before)
    else assert.ok(Math.abs(total(a) / before - 1) < 1e-6)
    assert.equal(a[(n * n) / 2 + n - 1] > 0.1, edge === 'Periodic')
  })
test('cosine solution follows analytic and discrete heat decay', () => {
  const a = initial('Mode'),
    b = new Float32Array(a.length)
  const exact = Math.exp(-32 * Math.PI ** 2 * kappa * dt * 256)
  const discrete = (1 - 8 * r * Math.sin((2 * Math.PI) / n) ** 2) ** 256
  for (let i = 0; i < 128; i++) {
    diffuse(a, b, 'Insulated')
    diffuse(b, a, 'Insulated')
  }
  const ratio = (a[0] - 0.5) / (initial('Mode')[0] - 0.5)
  assert.ok(Math.abs(ratio - exact) < 0.0002 && Math.abs(ratio - discrete) < 0.000003)
})

import { backward, stride } from '../../demos/heat/model.ts'
for (const edge of ['Cold', 'Insulated', 'Periodic'])
  test('implicit residual with ' + edge + ' edges', () => {
    const a = initial('Edge'),
      b = new Float32Array(a.length),
      rhs = new Float32Array(a.length)
    backward(a, b, rhs, edge)
    diffuse(a, b, edge)
    // b-a = r times the undivided Laplacian at the new time.
    const error = a.reduce((m, u, i) => Math.max(m, Math.abs(u - rhs[i] - stride * (b[i] - u))), 0)
    assert.ok(error < 1e-5, error)
  })
