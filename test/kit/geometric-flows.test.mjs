import assert from 'node:assert/strict'
import test from 'node:test'
import { connectivity, meshMetric } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { dot } from '../../demos/laplacian/solve.ts'
import {
  seed,
  bending,
  gradient,
  normalizedStep,
  willmoreStep,
} from '../../demos/geometric-flows/surface.ts'
import {
  geodesicLength,
  loop,
  shorten,
  intrinsicStep,
  R,
  r,
} from '../../demos/geometric-flows/loop.ts'
const tau = 2 * Math.PI

for (const ring of [false, true]) {
  const name = ring ? 'torus' : 'sphere'
  test(name + ' · area normalization, energy invariance and exact discrete gradient', () => {
    const s = seed(ring, 3, 0.18)
    let t = s
    for (let i = 0; i < 6; i++) t = normalizedStep(t, ring ? 0.00125 : 0.009)
    assert.ok(Math.abs(t.area - s.area) < 1e-10)
    const g = gradient(s),
      { x, faces } = s.mesh.geometry()
    assert.ok(Math.abs(dot(g, x)) < 1e-10)
    const energy = y => bending(meshMetric(triangleMesh({ faces, x: y }))).energy
    assert.ok(Math.abs(energy(x.map((a, i) => 2 * a + (i % 3))) - bending(s).energy) < 1e-10)
    const v = x.map((_, i) => Math.sin(i))
    const F = h => energy(x.map((a, i) => a + h * v[i]))
    assert.ok(Math.abs((F(1e-6) - F(-1e-6)) / 2e-6 - dot(g, v)) < 2e-6)
  })
  test(name + ' · quadrature approaches smooth energy and descent reduces discrete bending', () => {
    const exact = ring ? (Math.PI ** 2 * R ** 2) / (r * Math.sqrt(R ** 2 - r ** 2)) : 4 * Math.PI
    const err = l => Math.abs(bending(seed(ring, l, 0)).energy - exact)
    assert.ok(err(4) < 0.3 * err(3))
    let s = seed(ring, 3, 0.18)
    const initial = bending(s).energy
    for (let i = 0; i < 14; i++) {
      const t = willmoreStep(s, 0.005).surface
      assert.ok(bending(t).energy < bending(s).energy)
      assert.equal(connectivity(s.mesh).euler, connectivity(t.mesh).euler)
      s = t
    }
    assert.ok(bending(s).energy < 0.85 * initial)
  })
}

test('parallel on a revolution torus has the correct meridional velocity', () => {
  const w = [1, 0],
    x = loop(w, 128, 0)
  const y = intrinsicStep(x, w, false, 0.01)
  const speed = Math.sin(1.1) / (r * (R + r * Math.cos(1.1)))
  assert.ok(Math.abs((y[1] - x[1]) / 0.01 - speed) < 1e-10)
  const meridian = loop([0, 1], 128, 0)
  const stationary = intrinsicStep(meridian, [0, 1], false, 0.01)
  assert.ok(stationary.every((v, i) => Math.abs(v - meridian[i]) < 1e-12))
})

function winding(x, axis) {
  let turn = 0
  for (let i = axis; i < x.length; i += 2) {
    const a = x[(i + 2) % x.length] - x[i]
    turn += Math.atan2(Math.sin(a), Math.cos(a))
  }
  return Math.round(turn / tau) || 0
}
for (const w of [
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [2, 3],
])
  test('periods and shortening in class ' + w, () => {
    for (const flat of [true, false]) {
      const frames = shorten(w, flat)
      for (const [i, { x, length }] of frames.entries()) {
        assert.deepEqual([winding(x, 0), winding(x, 1)], w)
        if (i) assert.ok(length <= frames[i - 1].length + 1e-9)
      }
      const final = frames.at(-1).length
      if (flat) assert.ok(Math.abs(final - tau * Math.hypot(R * w[0], r * w[1])) < 1e-5)
      else if (!w[1]) assert.ok(Math.abs(final - tau * (R - r)) < 1e-6)
      else if (!w[0]) assert.ok(Math.abs(final - tau * r) < 1e-6)
    }
  })

test('mixed windings approach independent Clairaut geodesics under spatial refinement', () => {
  for (const w of [
    [1, 1],
    [2, 1],
    [2, 3],
  ]) {
    const reference = geodesicLength(w, false)
    const error = n => Math.abs(shorten(w, false, 0.68, n).at(-1).length - reference)
    const fine = error(256)
    assert.ok(fine < 0.0004 && fine < 0.3 * error(128))
  }
})
