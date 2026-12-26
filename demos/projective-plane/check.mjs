// node demos/projective-plane/check.mjs
import assert from 'node:assert/strict'
import { surfaceGeometry } from 'kit/math'
import { enter, place, surface } from './model.ts'

// At z = 0, D = -1 and g = (0, 0, -1/2), so X is two units up the axis.
const { x, y, z } = place([0, 0])
assert.deepEqual([x + 0, y, z + 0], [0, 2, 0])

let gap = 0
let twist = 0
for (let i = 0; i < 360; i++) {
  const angle = (Math.PI * i) / 360
  // Opposite points of the edge are one point of the surface.
  const [p, q] = [surface.evaluate(1, angle), surface.evaluate(1, angle + Math.PI)]
  gap = Math.max(gap, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))
  // A third of a turn of the disk is a third of a turn of the surface.
  const [a, b] = [surface.evaluate(0.8, angle), surface.evaluate(0.8, angle + (2 * Math.PI) / 3)]
  twist = Math.max(
    twist,
    Math.abs(a.y - b.y),
    Math.abs(Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)),
  )
}
console.log('opposite points differ by', gap, 'and the threefold symmetry by', twist)
assert.ok(gap < 1e-14 && twist < 1e-13)
assert.deepEqual(enter([1.25, 0]), [-0.75, -0])

// Bryant and Kusner: the integral of H² is 12π, the least possible for a
// surface with a triple point. The midpoint rule in r, over the disk.
let energy = 0
const [nr, na] = [80, 240]
for (let i = 0; i < nr; i++) {
  for (let j = 0; j < na; j++) {
    const { mean, area } = surfaceGeometry(
      surface.partials((i + 0.5) / nr, (2 * Math.PI * (j + 0.5)) / na),
    )
    energy += (mean * mean * area * 2 * Math.PI) / (nr * na)
  }
}
console.log('∫H² dA / 12π =', energy / (12 * Math.PI))
assert.ok(Math.abs(energy / (12 * Math.PI) - 1) < 1e-2)
