import assert from 'node:assert/strict'
import test from 'node:test'
import { cross, distance, dot, norm, normalize } from 'kit/math'
import { SO3 } from 'kit/math/lie'
import {
  bodies,
  fromPicture,
  near,
  orbit,
  portrait,
  thrown,
  toPicture,
  turnFor,
} from '../../demos/tumbling/model.ts'

const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const all = Object.values(bodies)

/** Moments by adding up small pieces of each solid, as the original demo does. */
function sampled(body) {
  const pieces = []
  const N = 24
  for (const part of body.parts) {
    const { density = 1, radius = 0 } = part
    const ends = part.rod ?? part.box ?? [part.ball, part.ball]
    const low = [0, 1, 2].map(i => Math.min(ends[0][i], ends[1][i]) - radius)
    const high = [0, 1, 2].map(i => Math.max(ends[0][i], ends[1][i]) + radius)
    const inside = p => {
      if (part.box) return true
      if (part.ball) return distance(p, part.ball) <= radius
      const u = normalize(ends[1].map((x, i) => x - ends[0][i]))
      const from = p.map((x, i) => x - ends[0][i])
      const along = dot(from, u)
      return along >= 0 && along <= distance(...ends) && norm(cross(from, u)) <= radius
    }
    const size = high.map((h, i) => (h - low[i]) / N)
    for (let k = 0; k < N ** 3; k++) {
      const at = [k % N, Math.floor(k / N) % N, Math.floor(k / N ** 2)]
      const p = at.map((n, i) => low[i] + (n + 0.5) * size[i])
      if (inside(p)) pieces.push([p, density * size[0] * size[1] * size[2]])
    }
  }
  const mass = pieces.reduce((sum, [, m]) => sum + m, 0)
  const sum = f => pieces.reduce((sum, [p, m]) => sum + m * f(p), 0) / mass
  return {
    center: [0, 1, 2].map(i => sum(p => p[i])),
    products: [sum(p => p[0] * p[1]), sum(p => p[1] * p[2]), sum(p => p[2] * p[0])],
    moments: [0, 1, 2].map(i => sum(p => dot(p, p) - p[i] ** 2)),
  }
}

test('The moments are those of the solids, about the center of mass and along its axes', () => {
  for (const body of [bodies['T-handle'], bodies.Book]) {
    const { center, products, moments } = sampled(body)
    for (const x of [...center, ...products]) close(x, 0, 2e-3)
    moments.forEach((moment, i) => close(moment / body.inertia[i], 1, 0.02))
  }
})

test('The angular momentum points up in space and keeps to its curve in the picture', () => {
  for (const body of all) {
    const start = near('Middle')
    const begun = thrown(body, fromPicture(body, start))
    const later = turnFor(body, begun, 7)
    const up = SO3.act(later.R, normalize(later.L))
    close(distance(up, [0, 0, 1]), 0, 1e-9)
    const at = normalize(toPicture(body, later.L))
    const curve = orbit(body, start)
    const nearest = Math.min(
      ...Array.from({ length: 20000 }, (_, i) => distance(curve(i / 20000), at)),
    )
    close(nearest, 0, 1e-3)
  }
})

test('Only a spin about the middle axis turns the body over', () => {
  const body = bodies['T-handle']
  const lowest = spin => {
    const start = near(spin)
    let state = thrown(body, fromPicture(body, start))
    let least = 1
    for (let i = 0; i < 400; i++) {
      state = turnFor(body, state, 0.03)
      least = Math.min(least, dot(normalize(toPicture(body, state.L)), start))
    }
    return least
  }
  assert.ok(lowest('Middle') < -0.9)
  assert.ok(lowest('Least') > 0.9 && lowest('Most') > 0.9)
})

test('The picture is a rotation of the body, and every curve lies on the sphere at one energy', () => {
  for (const body of all) {
    const [a, b] = [
      [0.3, 0.5, -0.8],
      [0.9, -0.2, 0.4],
    ]
    const there = L => toPicture(body, L)
    close(distance(there(cross(a, b)), cross(there(a), there(b))), 0)
    close(distance(fromPicture(body, there(a)), a), 0)
    const energy = p =>
      fromPicture(body, p).reduce((sum, x, i) => sum + x ** 2 / body.inertia[i], 0)
    const { curves, separating } = portrait(body)
    for (const curve of [...curves, ...separating, orbit(body, normalize([0.2, 0.3, 0.9]))]) {
      const points = [0, 0.13, 0.4, 0.77].map(curve)
      for (const p of points) {
        close(norm(p), 1)
        close(energy(p), energy(points[0]), 1e-9 * energy(points[0]))
      }
    }
    const through = normalize([-0.2, 0.3, 0.9])
    const curve = orbit(body, through)
    const nearest = Math.min(
      ...Array.from({ length: 5000 }, (_, i) => distance(curve(i / 5000), through)),
    )
    close(nearest, 0, 2e-3)
  }
})
