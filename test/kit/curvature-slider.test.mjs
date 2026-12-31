import assert from 'node:assert/strict'
import test from 'node:test'
import { cross, distance, dot, normalize } from 'kit/math'
import {
  angles,
  area,
  carried,
  curvatureAt,
  equilateral,
  FOOT,
  MOST,
  phaseOf,
  plane,
  reachOf,
  standing,
  turning,
  vectorTo,
} from '../../demos/curvature-slider/model.ts'

const { PI } = Math
const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const curvatures = [-1.2, -0.5, -1e-6, 0, 1e-6, 0.4, 1, 1.2]
const shapes = [
  equilateral,
  {
    curvature: -0.7,
    corners: [
      [1.1, 0.2],
      [-0.4, 0.9],
      [-0.3, -0.6],
    ],
  },
  {
    curvature: 0.8,
    corners: [
      [0.2, 0.1],
      [0.3, 1.2],
      [1, 0.4],
    ],
  }, // clockwise, the origin outside
]
const lengths = (X, [p, q, r]) => [X.distance(q, r), X.distance(r, p), X.distance(p, q)]

test('The sides keep their lengths for every curvature, and the triangle its way around', () => {
  for (const shape of shapes) {
    const old = plane(shape.curvature)
    const at = shape.corners.map(old.point)
    const wanted = lengths(old, at)
    for (const K of curvatures) {
      const X = plane(K)
      const corners = carried(shape, X)
      lengths(X, corners).forEach((side, i) => close(side, wanted[i], 1e-7))
      assert.equal(turning(corners), turning(at))
    }
    carried(shape, old).forEach((p, i) => close(distance(p, at[i]), 0))
  }
})

test('A small change of the curvature moves the corners a little', () => {
  for (const shape of shapes)
    for (const K of [shape.curvature, 0, 0.6]) {
      const place = K => {
        const X = plane(K)
        return carried(shape, X).map(p => vectorTo(X, p))
      }
      const [here, there] = [place(K), place(K + 1e-6)]
      here.forEach((p, i) => close(distance(p, there[i]), 0, 1e-5))
    }
})

test('The angles add up to a half turn and K times the area', () => {
  for (const shape of shapes)
    for (const K of curvatures) {
      const X = plane(K)
      const corners = carried(shape, X)
      const sum = angles(X, corners).reduce((a, b) => a + b)
      close(sum - PI, K * area(X, corners), 5e-5)
    }
  // Twice as many pieces divide what is left by four.
  const X = plane(1)
  const corners = carried(equilateral, X)
  const excess = angles(X, corners).reduce((a, b) => a + b) - PI
  const error = pieces => area(X, corners, pieces) - excess
  close(error(100) / error(200), 4, 0.05)
  const flat = plane(0)
  close(area(flat, carried(equilateral, flat)), (Math.sqrt(3) / 4) * 1.5 ** 2, 2e-5)
})

test('Three sides that would go more than once around the sphere are refused', () => {
  const large = {
    curvature: 0,
    corners: [
      [1.5, 0],
      [-0.8, 1.3],
      [-0.8, -1.3],
    ],
  }
  assert.throws(() => carried(large, plane(1.2)), /more than once around/)
  carried(large, plane(0.4))
})

test('The surface has its curvature, and its shape and extent change without a jump', () => {
  for (const K of curvatures) {
    const X = plane(K)
    const { to, partials, outward, reach, shift } = standing(X)
    const at = (s, a) => to(X.point([s * Math.cos(a), s * Math.sin(a)]))
    const [s, a, h] = [0.7, 0.4, 1e-5]
    const { u, v } = partials(s, a)
    const near = (p, q, d) => p.forEach((x, i) => close((x - q[i]) / (2 * h), d[i], 1e-6))
    near(at(s + h, a), at(s - h, a), u)
    near(at(s, a + h), at(s, a - h), v)
    const p = X.point([s * Math.cos(a), s * Math.sin(a)])
    close(dot(outward(p), normalize(cross(u, v))), 1, 1e-6)
    // On a sphere lengths are true. On the bowl the height counts negatively.
    close(u[0] ** 2 + u[1] ** 2 + Math.sign(K) * u[2] ** 2, 1, 1e-9)
    close(at(0, 0)[2] + at(reach, 0)[2], 0, 1e-9)
    close(at(0, 0)[2], shift)
  }
  for (const K of [0, 1 / FOOT ** 2])
    for (const step of [-1e-9, 1e-9]) close(reachOf(K + step), reachOf(K), 1e-3)
  close(reachOf(MOST), PI / Math.sqrt(MOST), 1e-9)
  for (const K of curvatures) close(curvatureAt(phaseOf(K)), K)
})
