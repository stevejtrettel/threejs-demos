import assert from 'node:assert/strict'
import test from 'node:test'
import { cross, distance, norm, normalize } from 'kit/math'
import {
  copyNear,
  curveOf,
  inCell,
  shapes,
  sumOf,
  torusOf,
} from '../../demos/adding-points/model.ts'

const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const names = Object.keys(shapes)
const near = (a, b, eps = 1e-8) =>
  a.forEach((z, i) => assert.ok(z.sub(b[i]).abs() < eps * (1 + z.abs()), `${z} and ${b[i]}`))

test('Adding on the torus is the rule of the line on the cubic', () => {
  const pairs = [
    [
      [0.21, 0.13],
      [0.34, 0.45],
    ],
    [
      [-0.7, 1.2],
      [0.4, 0.1],
    ],
    [
      [0.2, 0],
      [0.3, 0],
    ],
  ]
  for (const name of names) {
    const E = curveOf(name)
    for (const [p, q] of pairs) near(E.chordRule(p, q), E.onCubic(sumOf(p, q)))
    // The tangent, and two points that almost agree.
    near(E.chordRule([0.2, 0.3], [0.2, 0.3]), E.onCubic([0.4, 0.6]))
    near(E.chordRule([0.2, 0.3], [0.2 + 1e-5, 0.3]), E.onCubic([0.4 + 1e-5, 0.6]))
    // Zero is the point at infinity.
    assert.equal(E.onCubic([1, -2]), null)
    near(E.chordRule([0.2, 0.3], [1, 0]), E.onCubic([0.2, 0.3]))
    assert.equal(E.chordRule([0.2, 0.3], [-0.2, 0.7]), null)
  }
})

test('Real points are real, lie on the curve, and are found from the plane', () => {
  for (const name of names) {
    const E = curveOf(name)
    for (const p of [
      [0.3, 0.2],
      [0.8, 0.6],
      [-0.4, 0.9],
    ]) {
      const real = E.toReal(p)
      const [x, y] = E.onCubic(real)
      close(x.im, 0, 1e-9)
      close(y.im, 0, 1e-9)
      close(y.re ** 2, 4 * x.re ** 3 - E.g2 * x.re - E.g3, 1e-7 * (1 + y.re ** 2))
      const found = E.nearestReal([x.re, y.re], 3)
      const [a, b] = E.onCubic(found)
      close(Math.hypot(a.re - x.re, b.re - y.re), 0, 1e-4)
    }
  }
})

test('On the torus copies of a point agree, and its tangents and place are right', () => {
  for (const name of names) {
    const { at } = torusOf(name)
    const p = [0.23, 0.61]
    for (const [m, n] of [
      [1, 0],
      [0, 1],
      [-1, 2],
    ])
      close(distance(at(p).point, at([p[0] + m, p[1] + n]).point), 0, 1e-8)
    const h = 1e-5
    const moved = at([p[0] + h, p[1]]).point.map(
      (x, i) => (x - at([p[0] - h, p[1]]).point[i]) / (2 * h),
    )
    close(distance(moved, at(p).u), 0, 1e-5)
    // The middle of the usual parallelogram faces the reader, who looks along the second direction.
    const { u, v, point } = at([0.29, 0.27])
    const normal = normalize(cross(u, v))
    close(normal[0], 0, 1e-6)
    assert.ok(point[1] < 0 && Math.abs(normal[2]) > 0.3)
    assert.ok(norm(at([0.7, 0.8]).point) < 1.01)
  }
  inCell([1.2, -0.3]).forEach((x, i) => close(x, [0.2, 0.7][i]))
  copyNear([0.9, 0.1], [0.1, 0.95]).forEach((x, i) => close(x, [-0.1, 1.1][i]))
})
