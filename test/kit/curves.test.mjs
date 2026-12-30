import assert from 'node:assert/strict'
import test from 'node:test'
import {
  atUnitSpeed,
  circle,
  curve,
  distance,
  dot,
  norm,
  revolve,
  root,
  sub,
  through,
} from 'kit/math'
import { SU2 } from 'kit/math/lie'

const { PI, sin, cos } = Math
const near = (x, y, eps = 1e-12) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const velocity = (c, t, h = 1e-5) => sub(c.evaluate(t + h), c.evaluate(t - h)).map(x => x / (2 * h))

test('a root is found to the last digits, in few steps', () => {
  near(
    root(x => cos(x) - x, [0, 1]),
    0.7390851332151607,
    2e-16,
  )
  near(
    root(x => x ** 3 - 2, [0, 2]),
    Math.cbrt(2),
    5e-16,
  )
  near(
    root(x => (x - 1) ** 3, [0, 4]),
    1,
    1e-5,
  ) // rounding hides a triple root
  assert.equal(
    root(x => x, [0, 1]),
    0,
  )
  assert.equal(
    root(x => x, [-1, 0]),
    0,
  )
  near(
    root(x => 1 / x - 4, [0, 5]),
    0.25,
    1e-15,
  ) // infinite at one end
  let calls = 0
  near(
    root(x => (calls++, Math.exp(x) - 5), [-10, 10]),
    Math.log(5),
    1e-15,
  )
  assert.ok(calls < 20, String(calls))
  calls = 0
  near(
    root(x => (calls++, x ** 21 - 1e-9), [0, 3]),
    1e-9 ** (1 / 21),
    1e-15,
  )
  assert.ok(calls < 80, String(calls))
})

test('no root is invented at a pole, a jump, or without a change of sign', () => {
  assert.throws(() => root(x => x * x + 1, [-1, 1]), /opposite signs/)
  assert.throws(() => root(x => 1 / (x - 0.3), [0, 1]), /jumps past 0/)
  assert.throws(() => root(x => (x < 0.3 ? -1 : 1), [0, 1]), /jumps past 0/)
  assert.throws(() => root(x => Math.sqrt(x), [-1, 1]), /no value/)
})

test('a circle lies in its plane and turns counterclockwise about the normal', () => {
  assert.deepEqual(circle([1, 2], 3).evaluate(0), [4, 2])
  const flat = circle([1, 2, 3], 2)
  assert.deepEqual(flat.evaluate(0), [3, 2, 3])
  for (const normal of [
    [0, 0, 1],
    [0, 0, -2],
    [1, 0, 0],
    [-3, 0.1, 0.2],
    [1, 1, 1],
  ]) {
    const c = circle([1, 2, 3], 2, normal)
    for (const t of [0.3, 2, 5]) {
      const arm = sub(c.evaluate(t), [1, 2, 3])
      near(norm(arm), 2)
      near(dot(arm, normal), 0)
      const v = velocity(c, t)
      const spin = [
        arm[1] * v[2] - arm[2] * v[1],
        arm[2] * v[0] - arm[0] * v[2],
        arm[0] * v[1] - arm[1] * v[0],
      ]
      near(dot(spin, normal), 4 * norm(normal), 1e-8)
    }
  }
  assert.throws(() => circle([0, 0], -1), /radius/)
})

test('a profile turned about the axis gives the torus, with normals outward', () => {
  const torus = revolve(circle([2, 0], 1))
  const [x, y, z] = torus.evaluate(0.7, 1.1)
  near(x, (2 + cos(1.1)) * cos(0.7))
  near(y, (2 + cos(1.1)) * sin(0.7))
  near(z, sin(1.1))
})

test('a spline meets its points and is smooth there, open or closed', () => {
  const points = [
    [0, 0, 0],
    [1, 2, 0],
    [1.1, 2, 0.5],
    [4, -1, 1],
    [5, 0, 7],
  ]
  for (const closed of [false, true]) {
    const c = through(points, { closed })
    let t = 0
    points.forEach((p, i) => {
      near(distance(c.evaluate(Math.min(t, c.domain.b)), p), 0, 1e-12)
      if (i > 0 && i < 4) {
        // One-sided second derivatives, exact on cubics: equal on the two sides.
        const h = 1e-3
        const second = side => {
          const [p0, p1, p2, p3] = [0, 1, 2, 3].map(k => c.evaluate(t + side * k * h))
          return p0.map((x, j) => (2 * x - 5 * p1[j] + 4 * p2[j] - p3[j]) / h ** 2)
        }
        near(distance(second(1), second(-1)), 0, 1e-6)
      }
      t += Math.sqrt(distance(p, points[(i + 1) % 5]))
    })
    if (closed) {
      near(distance(c.evaluate(0), c.evaluate(c.domain.b)), 0, 1e-12)
      const h = 1e-5
      const out = sub(c.evaluate(h), c.evaluate(0))
      const back = sub(c.evaluate(c.domain.b), c.evaluate(c.domain.b - h))
      near(distance(out, back) / h, 0, 2e-3)
    }
  }
})

test('splines through points of a circle converge to it at fourth order', () => {
  const error = n => {
    const c = through(
      Array.from({ length: n }, (_, i) => circle([0, 0], 1).evaluate((2 * PI * i) / n)),
      { closed: true },
    )
    return Math.max(
      ...Array.from({ length: 500 }, (_, i) =>
        Math.abs(norm(c.evaluate((c.domain.b * i) / 500)) - 1),
      ),
    )
  }
  const order = Math.log2(error(16) / error(32))
  assert.ok(order > 3.8 && order < 4.2, String(order))
})

test('two points give a segment, and bad lists are refused', () => {
  near(
    distance(
      through([
        [0, 0],
        [4, 2],
      ]).evaluate(1),
      [4 / 20 ** 0.25, 2 / 20 ** 0.25],
    ),
    0,
    1e-12,
  )
  assert.throws(() => through([[0, 0]]), /at least 2/)
  assert.throws(
    () =>
      through(
        [
          [0, 0],
          [1, 0],
        ],
        { closed: true },
      ),
    /at least 3/,
  )
  assert.throws(
    () =>
      through([
        [0, 0],
        [1, 1],
        [1, 1],
      ]),
    /Points 1 and 2/,
  )
})

test('at unit speed, distance along the curve is the parameter', () => {
  const parabola = curve([-1, 2], t => [t, t * t])
  const exact = t => (t * Math.sqrt(1 + 4 * t * t)) / 2 + Math.asinh(2 * t) / 4
  const even = atUnitSpeed(parabola)
  near(even.domain.b, exact(2) - exact(-1), 1e-10)
  for (const s of [0, 1e-9, 0.4, 1.5, 3, even.domain.b])
    near(exact(even.evaluate(s)[0]) - exact(-1), s, 1e-9)

  // A very uneven parameter, one that stops for a while, and a curve in S³.
  near(atUnitSpeed(curve([0, 1], t => [cos(6 * t ** 5), sin(6 * t ** 5)])).domain.b, 6, 1e-9)
  const pause = t => (t < 1 ? t : t < 2 ? 1 : t - 1)
  const stops = atUnitSpeed(curve([0, 3], t => [cos(pause(t)), sin(pause(t))]))
  near(stops.domain.b, 2, 1e-10)
  for (const s of [0.5, 1, 1.01, 1.5]) near(distance(stops.evaluate(s), [cos(s), sin(s)]), 0, 1e-9)
  const orbit = atUnitSpeed(curve([0, 1], t => SU2.exp([0, 0, 2], t)))
  near(orbit.domain.b, 1, 1e-10)
  // A corner is allowed.
  near(atUnitSpeed(curve([-1, 1.3], t => [t, Math.abs(t)])).domain.b, 2.3 * Math.SQRT2, 1e-8)
  assert.throws(() => atUnitSpeed(curve([0, 1], () => [1, 1])), /does not move/)
})
