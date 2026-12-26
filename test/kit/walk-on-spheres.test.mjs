import test from 'node:test'
import assert from 'node:assert/strict'
import { annulus, walk, exact, epsilon } from '../../demos/walk-on-spheres/model.ts'
test('the conformal potential takes the prescribed boundary values', () => {
  for (const a of [0, 0.42, 0.75]) {
    const d = annulus(a)
    for (let k = 0; k < 100; k++) {
      const x = Math.cos(k),
        y = Math.sin(k)
      assert.ok(Math.abs(exact(d, x, y)) < 1e-12)
      assert.ok(Math.abs(exact(d, d.c + d.r * x, d.r * y) - 1) < 1e-12)
    }
  }
})
test('maximal disks touch a wall and hit rates match harmonic measure', () => {
  let seed = 71
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const d = annulus(0.48)
  for (const [x, y] of [
    [-0.31, 0.25],
    [0.04, -0.14],
    [0.45, 0.6],
  ]) {
    const trace = []
    walk(d, x, y, random, trace)
    for (const p of trace) {
      assert.ok(p.r + Math.hypot(p.x, p.y) <= 1 + 1e-12)
      assert.ok(Math.hypot(p.x - d.c, p.y) >= p.r + d.r - 1e-12)
    }
    assert.ok(trace.at(-1).r <= epsilon)
    let hits = 0
    for (let i = 0; i < 12000; i++) hits += walk(d, x, y, random)
    assert.ok(Math.abs(hits / 12000 - exact(d, x, y)) < 0.016)
  }
})
