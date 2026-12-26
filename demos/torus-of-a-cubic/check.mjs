// node demos/torus-of-a-cubic/check.mjs
import assert from 'node:assert/strict'
import { complex } from 'kit/math/complex'
import {
  curveOf,
  cycle,
  halveY,
  line,
  picture,
  threePoints,
  torus,
  velocity,
  volume,
  SIDE,
} from './model.ts'

const list = p => (Array.isArray(p) ? p : [p.x, p.y, p.z])
const distance = (p, q) => Math.hypot(...list(p).map((x, k) => x - list(q)[k]))
for (const [a, b] of [
  [-1, 0.3],
  [1, 1],
  [-2.5, -0.2],
  [0, 1],
]) {
  const E = curveOf(a, b)
  const L = E.lattice
  // The points satisfy the equation, also beside infinity.
  for (let i = 0; i < 40; i++) {
    const [X, Y, W] = halveY(E.point(L.at(i / 40, ((i * i) % 40) / 40)))
    const right = X.pow(3).add(X.mul(W).mul(W).mul(a)).add(W.pow(3).mul(b))
    assert.ok(Y.mul(Y).mul(W).sub(right).abs() < 1e-12 * (1 + X.abs() ** 3))
  }
  // The velocity against differences of the picture, in both charts.
  const { place, push } = picture(cycle(0.7))
  for (const z of [L.at(0.3, 0.4), L.at(0.02, 0.01), complex(0), L.at(0.5, 0)]) {
    for (const step of [complex(1e-5), complex(0, 1e-5)]) {
      const [before, after] = [z.sub(step), z.add(step)].map(v => place(halveY(E.point(v))))
      const p = E.point(z)
      const speed = push(
        halveY(p),
        halveY(velocity(E, p)).map(v => v.mul(step.div(1e-5))),
      )
      assert.ok(
        distance(
          after.map((x, k) => (x - before[k]) / 2e-5),
          speed,
        ) <
          1e-7 * (1 + Math.hypot(...speed)),
      )
    }
  }
  // The seams close.
  const X = torus(E)(cycle(1))
  for (let k = 0; k <= SIDE; k++) {
    assert.ok(distance(X.evaluate(k / SIDE, 0), X.evaluate(k / SIDE, 1)) < 1e-12)
    assert.ok(distance(X.evaluate(0, k / SIDE), X.evaluate(1, k / SIDE)) < 1e-12)
  }
  // The third point is on the line through the first two, and on the tangent.
  for (const [z, w] of [
    [L.at(0.2, 0.3), L.at(0.7, 0.1)],
    [L.at(0.2, 0.3), L.at(0.2, 0.3)],
  ]) {
    const points = threePoints(E, z, w)
    assert.ok(volume(points) < 1e-13)
    const sphere = line(E, z, w)(cycle(1))
    const target = picture(cycle(1)).place(points[2])
    let nearest = Infinity
    for (let i = 0; i <= 200; i++) {
      for (let j = 0; j <= 200; j++) {
        nearest = Math.min(
          nearest,
          distance(sphere.evaluate((Math.PI * i) / 200, (Math.PI * j) / 100), target),
        )
      }
    }
    assert.ok(nearest < 0.06, `the line misses by ${nearest}`)
  }
}
// A basis is followed through the wall where the reduced one changes.
let E = curveOf(-1, 0.3)
for (let b = 0.3; b > -0.3; b -= 0.02) {
  const next = curveOf(-1, b, E.lattice)
  next.lattice.periods.forEach((w, k) => assert.ok(w.sub(E.lattice.periods[k]).abs() < 0.2))
  E = next
}
console.log('ok')
