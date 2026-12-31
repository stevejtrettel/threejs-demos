import assert from 'node:assert/strict'
import test from 'node:test'
import { cross, distance, dot, norm, normalize, scale, sub } from 'kit/math'
import {
  allowed,
  PERIOD,
  rolledAt,
  shapes,
  timeOf,
  unrolling,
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
