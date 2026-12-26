// node demos/ten-soap/check.mjs
import assert from 'node:assert/strict'
import {
  area,
  areaOf,
  catenoid,
  catenoids,
  diskArea,
  distanceOf,
  equalS,
  isOpen,
  lastDistance,
  lastS,
  neckOf,
  relax,
  stretch,
} from './model.ts'

const near = (name, found, expected, within) => {
  console.log(name, found, 'expected', expected)
  assert.ok(Math.abs(found - expected) < within, name)
}

// Published constants, for rings of radius 1: half the last distance is the Laplace limit.
near('last half distance', lastDistance / 2, 0.6627434193491816, 1e-12)
near('half distance where the disks win', distanceOf(equalS) / 2, 0.5276973969625, 1e-9)

// The film pulls on a ring with force 2π·neck, so that is the slope of area against distance.
for (const s of [0.3, 0.9, 1.6, 3]) {
  const e = 1e-5
  const slope = (areaOf(s + e) - areaOf(s - e)) / (distanceOf(s + e) - distanceOf(s - e))
  near(`force at s = ${s}`, slope, 2 * Math.PI * neckOf(s), 1e-6)
}

// The area formula against the area of the cones that are drawn.
for (const s of [0.5, lastS, 3]) near(`area at s = ${s}`, area(catenoid(s)), areaOf(s), 4e-3)

/** Does area increase in every direction? Varies the radii of the discrete film alone,
 * and counts negative directions by elimination in the second derivative of its area. */
function negativeDirections(profile) {
  const h = 1e-4
  const at = (i, j, a, b) =>
    area(profile.map(([x, r], k) => [x, r + (k === i ? a : 0) + (k === j ? b : 0)]))
  const second = (i, j) =>
    (at(i, j, h, h) - at(i, j, h, -h) - at(i, j, -h, h) + at(i, j, -h, -h)) / (4 * h * h)
  let negative = 0
  let pivot = Infinity
  for (let i = 0; i < profile.length - 1; i++) {
    pivot = second(i, i) - (i ? second(i, i - 1) ** 2 / pivot : 0)
    if (pivot < 0) negative++
  }
  return negative
}
for (const d of [0.4, 1.0, 1.25, 1.31]) {
  const { stable, unstable } = catenoids(d)
  const found = [stable, unstable].map(s => negativeDirections(catenoid(s)))
  console.log(`negative directions at distance ${d}: thick ${found[0]}, thin ${found[1]}`)
  assert.deepEqual(found, [0, 1])
}

// Descent of area knows nothing of catenoids. It must find one below the last distance
// and none above.
function settle(distance) {
  let film = stretch(catenoid(0.9), distance / distanceOf(0.9))
  let before = Infinity
  let steps = 0
  while (Math.abs(before - area(film)) > 1e-9 && steps < 4000) {
    before = area(film)
    film = relax(film, 0.01)
    steps++
    assert.ok(area(film) < before + 2e-3, 'area rose')
  }
  return { film, steps }
}
for (const d of [1.2, 1.3, 1.32]) {
  const { film, steps } = settle(d)
  console.log(steps, 'steps')
  near(`neck reached at distance ${d}`, film[0][1], neckOf(catenoids(d).stable), 0.01)
}
for (const d of [1.33, 1.4, 1.6]) {
  const { film, steps } = settle(d)
  assert.ok(!isOpen(film))
  near(`area left at distance ${d} after ${steps} steps`, area(film), diskArea, 1e-3)
}
