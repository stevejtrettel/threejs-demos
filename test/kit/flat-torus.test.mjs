import assert from 'node:assert/strict'
import test from 'node:test'
import { dot, scale, sub } from 'kit/math'
import { flatTorus, hopfTorus } from 'kit/math/lie'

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

test('The torus over the curve has the shape that was asked for', () => {
  for (const [x, y] of taus)
    for (const waves of [3, 5]) {
      const { modulus } = hopfTorus(flatTorus([x, y], { waves }).loop, PI)
      // The two sides of the sheet are 1 and τ, up to one complex factor.
      const [p, q] = [[modulus[0] + 1, modulus[1]], modulus]
      const size = p[0] ** 2 + p[1] ** 2
      close((q[0] * p[0] + q[1] * p[1]) / size, x, 1e-8)
      close((q[1] * p[0] - q[0] * p[1]) / size, y, 1e-8)
    }
})

test('Rolling the plane onto the torus keeps lengths and closes up along both sides', () => {
  for (const tau of taus) {
    const { at, sides } = flatTorus(tau)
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

test('The picture in space is conformal, with the right tangents, and other shapes are refused', () => {
  for (const tau of taus) {
    const { seen } = flatTorus(tau, { waves: 5 })
    const [x, y, h] = [1.1, 0.8, 1e-5]
    const { along, across } = seen(x, y)
    close(dot(along, across) / dot(along, along), 0, 1e-6)
    close(dot(across, across) / dot(along, along), 1, 1e-6)
    const difference = (dx, dy) =>
      scale(1 / (2 * h), sub(seen(x + dx, y + dy).point, seen(x - dx, y - dy).point))
    difference(h, 0).forEach((c, i) => close(c, along[i], 1e-6))
    difference(0, h).forEach((c, i) => close(c, across[i], 1e-5))
  }
  for (const tau of [
    [-0.2, 1.2],
    [0.3, 0.5],
    [0.7, 1],
  ])
    assert.throws(() => flatTorus(tau), /Expected a shape/)
})
