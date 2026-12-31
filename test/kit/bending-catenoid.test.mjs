import assert from 'node:assert/strict'
import test from 'node:test'
import { cross, dot, norm, normalize, scale, sub } from 'kit/math'
import {
  curvature,
  family,
  gap,
  normal,
  onward,
  shapes,
  toward,
  waistLength,
} from '../../demos/bending-catenoid/model.ts'

const { PI, cosh, sin } = Math
const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const angles = [0, 0.4, PI / 2, 2.1, PI, 4, (3 * PI) / 2]
const spots = [
  [0.3, 0],
  [-2, 0.7],
  [2.9, -1.4],
  [1, 1.2],
]

/** Derivatives by differences, from the positions alone. */
function measured(X, [u, v]) {
  const h = 1e-4
  const at = (i, j) => X.evaluate(u + i * h, v + j * h)
  const half = (p, q) => scale(1 / (2 * h), sub(p, q))
  const second = (p, q, r) => scale(1 / h ** 2, sub(sub(p, q), sub(q, r)))
  const [a, b] = [half(at(1, 0), at(-1, 0)), half(at(0, 1), at(0, -1))]
  const n = normalize(cross(a, b))
  const [uu, vv] = [second(at(1, 0), at(0, 0), at(-1, 0)), second(at(0, 1), at(0, 0), at(0, -1))]
  const uv = scale(1 / (4 * h ** 2), sub(sub(at(1, 1), at(1, -1)), sub(at(-1, 1), at(-1, -1))))
  const [E, F, G] = [dot(a, a), dot(a, b), dot(b, b)]
  const [L, M, N] = [uu, uv, vv].map(d => dot(d, n))
  return {
    a,
    b,
    n,
    E,
    F,
    G,
    gauss: (L * N - M * M) / (E * G - F * F),
    mean: (E * N - 2 * F * M + G * L) / (2 * (E * G - F * F)),
  }
}

test('Bending keeps lengths, the curvature and the normal, and every surface is minimal', () => {
  for (const angle of angles) {
    const X = family(angle)
    for (const spot of spots) {
      const { a, b, n, E, F, G, gauss, mean } = measured(X, spot)
      const { u, v } = X.partials(...spot)
      for (const i of [0, 1, 2]) {
        close(u[i], a[i], 1e-7)
        close(v[i], b[i], 1e-7)
        close(normal(spot)[i], n[i], 1e-7)
      }
      close(E, cosh(spot[1]) ** 2, 1e-6)
      close(G, cosh(spot[1]) ** 2, 1e-6)
      close(F, 0, 1e-6)
      close(gauss, curvature(spot[1]), 1e-5)
      close(mean, 0, 1e-5)
    }
  }
})

test('The waist keeps its length while its ends move apart', () => {
  for (const angle of angles) {
    close(waistLength(family(angle)), 2 * PI, 1e-5)
    close(gap(family(angle)), 2 * PI * Math.abs(sin(angle)))
  }
})

test('Half way around every point is at the opposite one, and the two helicoids are mirror images', () => {
  const [catenoid, right, opposite, left] = Object.values(shapes).map(d => family((d * PI) / 180))
  for (const [u, v] of spots) {
    close(norm(sub(opposite.evaluate(u, v), scale(-1, catenoid.evaluate(u, v)))), 0)
    // The mirror reverses the axis, which lies along the first direction.
    const [x, y, z] = right.evaluate(u, v)
    close(norm(sub(left.evaluate(u, -v), [-x, y, z])), 0)
  }
})

test('It goes all the way around and lingers at the shapes with names', () => {
  let angle = 0
  let time = 0
  const near = { here: 0, away: 0 }
  do {
    const next = onward(angle, 1 / 60, null)
    near[Math.abs(((angle + 45) % 90) - 45) < 10 ? 'here' : 'away'] += 1 / 60
    time += 1 / 60
    if (next < angle) break
    angle = next
  } while (time < 100)
  assert.ok(time > 15 && time < 60, `${time} seconds`)
  // Evenly it would spend two ninths of the time there.
  assert.ok(near.here > 0.35 * time, `${near.here} of ${time}`)
})

test('It takes the short way to a shape and stops exactly there', () => {
  const trip = (from, to) => {
    const goal = toward(from, to)
    let angle = from
    let time = 0
    do {
      angle = onward(angle, 1 / 60, goal)
      time += 1 / 60
      assert.ok(angle >= 0 && angle < 360)
    } while (angle !== to && time < 60)
    return { way: goal.way, time }
  }
  assert.equal(trip(0, 90).way, 1)
  assert.equal(trip(90, 0).way, -1)
  assert.equal(trip(38, 270).way, -1)
  assert.equal(trip(300, 0).way, 1)
  assert.ok(trip(0, 90).time < 8 && trip(90, 0).time < 8)
  // From the shape itself it goes once around.
  assert.ok(trip(90, 90).time > 20 && trip(90, 90).time < 40)
})
