import assert from 'node:assert/strict'
import test from 'node:test'
import { cross, distance, dot, norm, normalize, scale, sub } from 'kit/math'
import { hopfTorus } from 'kit/math/lie'
import {
  allowed,
  loopOf,
  PERIOD,
  rolledAt,
  rolling,
  shapes,
  timeOf,
  unrolling,
  waveFor,
} from '../../demos/rolling-torus/model.ts'

const { PI, sqrt } = Math
const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const taus = [
  [0, 1],
  [0.5, sqrt(3) / 2],
  [0.2, 1.3],
  [0, 1.8],
  [0.5, 2],
  [0.05, 1.05],
]

test('There is a wave for every shape of torus, and the library finds that shape in it', () => {
  for (const [x, y] of taus)
    for (const waves of [3, 5]) {
      const { modulus } = hopfTorus(loopOf(waveFor([x, y], waves)), PI)
      // The two sides of the sheet are 1 and τ, up to one complex factor.
      const [p, q] = [[modulus[0] + 1, modulus[1]], modulus]
      const size = p[0] ** 2 + p[1] ** 2
      close((q[0] * p[0] + q[1] * p[1]) / size, x, 1e-8)
      close((q[1] * p[0] - q[0] * p[1]) / size, y, 1e-8)
    }
})

test('Rolling the plane onto the torus keeps lengths and closes up along both sides', () => {
  for (const tau of taus) {
    const { at, sides } = rolling(waveFor(tau, 4))
    for (const [x, y] of [
      [0.3, 0.2],
      [-2, 1.7],
      [4, -0.9],
    ]) {
      const { point, along, across } = at(x, y)
      const inner = (v, w) => v.reduce((sum, c, i) => sum + c * w[i], 0)
      close(inner(point, point), 1, 1e-7)
      close(inner(along, along), 1, 1e-6)
      close(inner(across, across), 1, 1e-5)
      close(inner(along, across), 0, 1e-5)
      for (const [a, b] of sides) at(x + a, y + b).point.forEach((c, i) => close(c, point[i], 1e-9))
      const h = 1e-5
      const step = (dx, dy) => sub(at(x + dx, y + dy).point, at(x - dx, y - dy).point)
      scale(1 / (2 * h), step(h, 0)).forEach((c, i) => close(c, along[i], 1e-7))
      scale(1 / (2 * h), step(0, h)).forEach((c, i) => close(c, across[i], 1e-6))
    }
  }
})

test('The sheet begins flat with the right shape, level, and ends as a closed torus', () => {
  for (const tau of taus) {
    const stage = unrolling(tau, 4)
    const flat = stage(0).point
    const corner = flat(-0.5, -0.5)
    const [a, b] = [sub(flat(0.5, -0.5), corner), sub(flat(-0.5, 0.5), corner)]
    close(dot(a, b) / dot(a, a), tau[0], 1e-5)
    close(norm(cross(a, b)) / dot(a, a), tau[1], 1e-5)
    close(a[1], 0, 1e-9)
    for (const p of [a, b]) close(p[2], 0, 1e-9)

    const { point } = stage(1)
    for (const s of [-0.5, -0.1, 0.35]) {
      close(distance(point(s, -0.5), point(s, 0.5)), 0, 1e-8)
      close(distance(point(-0.5, s), point(0.5, s)), 0, 1e-8)
    }
  }
})

test('Every stage has right angles where the sheet has them, exact normals, and nothing jumps', () => {
  for (const tau of taus) {
    const stage = unrolling(tau, 4)
    for (const t of [0, 0.05, 0.4, 1]) {
      const { point, partials } = stage(t)
      const [s, u, h] = [0.21, -0.3, 1e-5]
      const { u: a, v: b } = partials(s, u)
      const [da, db] = [
        scale(1 / (2 * h), sub(point(s + h, u), point(s - h, u))),
        scale(1 / (2 * h), sub(point(s, u + h), point(s, u - h))),
      ]
      close(dot(normalize(cross(a, b)), normalize(cross(da, db))), 1, 1e-7)
      // The picture is conformal, so the parallelogram of the tangents keeps its shape.
      close(dot(a, b) / dot(a, a), tau[0], 1e-4)
      const after = stage(Math.min(1, t + 1e-5)).point(s, u)
      close(distance(after, point(s, u)), 0, 1e-4)
    }
  }
})

test('The slider finds its time, and the chart keeps to shapes that count once', () => {
  for (const rolled of [0, 0.2, 0.9, 1]) close(rolledAt(timeOf(rolled)), rolled, 1e-9)
  close(rolledAt(PERIOD - 1e-9), 0, 1e-9)
  for (const tau of Object.values(shapes)) allowed(tau).forEach((c, i) => close(c, tau[i]))
  assert.deepEqual(allowed([-1, 0]), [0, 1])
  close(Math.hypot(...allowed([0.3, 0.1])), 1)
})
