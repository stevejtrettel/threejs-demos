// Run with `node demos/ten-seifert/check.mjs`. The model never mentions linking numbers or circles,
// so these test the fibers, the turn and the projection together.
import assert from 'node:assert/strict'
import { cross, distance, dot, norm, sub } from 'kit/math'
import { cores, fiber, project, turned } from './model.ts'

const degree = Math.PI / 180

/** A turned loop in space as a closed polygon. */
function polygon(loop, angle, sides) {
  const [{ path, closed }] = project(turned(loop, angle), 1e4)
  assert(closed)
  return Array.from({ length: sides }, (_, i) => path.evaluate(i / sides))
}

/** Gauss's integral, by the midpoint rule on two polygons. */
function linking(first, second) {
  const edges = loop =>
    loop.map((p, i) => {
      const q = loop[(i + 1) % loop.length]
      return { middle: p.map((x, k) => (x + q[k]) / 2), edge: sub(q, p) }
    })
  const others = edges(second)
  let sum = 0
  for (const a of edges(first))
    for (const b of others) {
      const apart = sub(a.middle, b.middle)
      sum += dot(apart, cross(a.edge, b.edge)) / norm(apart) ** 3
    }
  return sum / (4 * Math.PI)
}

// Orbits with weights 2 and 3 link 6 times, and link the exceptional orbits 2 and 3 times.
let worst = 0
for (const [alpha, angle] of [
  [45, 20],
  [45, 110],
  [30, 75],
  [65, 200],
]) {
  const loops = [fiber(alpha * degree), fiber((alpha + 10) * degree, 0.8), ...cores]
  const [knot, near, axis, ring] = loops.map(loop => polygon(loop, angle * degree, 1500))
  const found = [linking(knot, near), linking(knot, axis), linking(knot, ring), linking(axis, ring)]
  console.log(`α = ${alpha}°, turned ${angle}°:`, found.map(n => n.toFixed(5)).join('  '))
  ;[6, 2, 3, 1].forEach((n, i) => (worst = Math.max(worst, Math.abs(Math.abs(found[i]) - n))))
}
console.log('farthest from ±(6, 2, 3, 1):', worst.toExponential(1))
assert(worst < 1e-2)

// Stereographic projection takes circles to circles, so every turned core is a round one.
let bent = 0
for (let angle = 5; angle < 360; angle += 10)
  for (const core of cores) {
    const points = polygon(core, angle * degree, 400)
    const center = [0, 1, 2].map(k => points.reduce((sum, p) => sum + p[k], 0) / points.length)
    const radii = points.map(p => distance(p, center))
    bent = Math.max(bent, Math.max(...radii) / Math.min(...radii) - 1)
  }
console.log('cores differ from round circles by', bent.toExponential(1))
assert(bent < 1e-3)

// The trefoil reaches -1 at the angles 90° ± α, and at no other.
for (const alpha of [15, 45, 80]) {
  const lowest = angle => {
    const loop = turned(fiber(alpha * degree), angle * degree)
    return Math.min(...Array.from({ length: 721 }, (_, i) => loop.evaluate((i * Math.PI) / 360)[0]))
  }
  const passes = Array.from({ length: 360 }, (_, angle) => angle).filter(a => lowest(a) < -1 + 1e-9)
  console.log(`α = ${alpha}°: the trefoil passes through infinity at`, passes)
  assert.deepEqual(passes, [90 - alpha, 90 + alpha])
}
