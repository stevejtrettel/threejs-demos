import test from 'node:test'
import assert from 'node:assert/strict'
import { surfaces, distance, sub, mul, tau } from '../../demos/surface-paths/geometry.ts'
import {
  shooter,
  discover,
  follow,
  branch,
  shorter,
  triple,
} from '../../demos/surface-paths/maxwell.ts'

test('Angular and time derivatives of the endpoint agree with independent shots', () => {
  const shoot = shooter(surfaces[0], [1.28, 0, 0])
  const a = 0.59,
    t = 1.3,
    h = 1e-5,
    z = shoot(a, t)
  const diff = (da, dt) => mul(sub(shoot(a + da, t + dt).p, shoot(a - da, t - dt).p), 0.5 / h)
  assert.ok(distance(z.angular, diff(h, 0)) < 1e-6)
  assert.ok(distance(z.v, diff(0, h)) < 1e-6)
})
test('Opposite meridians continue through the symmetric torus meeting', () => {
  const s = surfaces[0],
    p = [1.28, 0, 0],
    target = [0.52, 0, 0],
    t = 0.38 * Math.PI
  const result = branch(s, p, [Math.PI / 2, (3 * Math.PI) / 2, t], target, 2, 0.07, 6)
  assert.ok(result.samples.length >= 13)
  const mid = result.samples.find(z => distance(z.p, target) < 1e-7)
  assert.ok(distance(mid.p, target) < 1e-7)
  assert.ok(Math.abs(mid.x[2] - t) < 1e-7)
  for (const z of result.samples) {
    assert.ok(z.gap < 1e-8)
    assert.ok(z.x[2] > t - 1e-7)
  }
  assert.equal(branch(s, p, [0, tau, 1], target, 2), null)
})
test('The ellipsoid branch approaches the diagonal on both ends without exchanging labels', () => {
  const s = surfaces[2],
    p = [0.5220069625160253, -0.7280958761210697, 0.29975859808362787]
  const d = discover(s, p, 4)
  const result = follow(s, p, 4, d, 0)
  assert.deepEqual(result.ends, ['headings merge', 'headings merge'])
  assert.ok(result.samples.length > 30)
  for (const z of result.samples) {
    assert.ok(z.gap < 1e-7)
    assert.ok(z.x[1] > z.x[0] && z.x[1] < z.x[0] + tau)
  }
})
test('Gyroid triple persists on refinement and another pair has a shorter witness', () => {
  const s = surfaces[4],
    p = [0.3885642445876828, -0.5991024719974223, 0.5124833435986078]
  const d = discover(s, p, 1.1),
    result = follow(s, p, 1.1, d, 0)
  const hit = result.hits[0]
  assert.ok(hit.gap < 1e-7)
  assert.ok(Math.abs(hit.x[3] - 0.61718) < 1e-4)
  const fine = triple({ ...s, step: s.step / 2 }, p, hit.x, hit.p, 1.1)
  assert.ok(distance(hit.x, fine.x) < 1e-5)
  for (const i of [0, 1]) {
    const other = branch(s, p, [hit.x[i], hit.x[2], hit.x[3]], hit.p, 1.1, 0.03, 3)
    assert.ok(other.samples.length >= 3)
  }
  const sample = result.samples.find(z => z.x[2] > 0.65 && z.x[2] < 0.71)
  const witness = shorter(s, p, sample.p, sample.x[2], d.rays)
  assert.ok(witness.t < sample.x[2] - 0.02)
  assert.ok(witness.gap < 1e-7)
})
