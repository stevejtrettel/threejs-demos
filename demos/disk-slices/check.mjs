// node demos/disk-slices/check.mjs
import assert from 'node:assert/strict'
import { profiles, slices } from './model.ts'

const { Bell, Ball, Cone, Beads } = profiles
const near = (a, b, tolerance = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)), `${a} is not ${b}`)
const error = (profile, n, rule) => slices(profile, n, rule).volume - profile.volume

// The volumes of the disks that are drawn, from their faces and radii.
for (const profile of Object.values(profiles))
  for (const rule of ['left', 'midpoint', 'right']) {
    const { disks, volume, areas, parts } = slices(profile, 37, rule)
    near(
      disks.reduce((sum, [p, q, r]) => sum + Math.PI * r * r * (q[0] - p[0]), 0),
      volume,
    )
    near(
      areas.reduce((sum, A, k) => sum + A * (parts[k][1] - parts[k][0]), 0),
      volume,
    )
  }

// The ball and the cone have a quadratic area, so the errors have closed forms, with h the thickness.
for (const n of [1, 6, 50]) {
  const h = 6 / n
  near(error(Ball, n, 'midpoint'), (Math.PI * 3 * h * h) / 6)
  near(error(Ball, n, 'left'), (-Math.PI * 3 * h * h) / 3)
  near(error(Ball, n, 'right'), error(Ball, n, 'left'))
  const k = 5 / n
  near(error(Cone, n, 'midpoint'), (-Math.PI * 5 * k * k) / 48)
  near(error(Cone, n, 'right') - error(Cone, n, 'left'), k * Math.PI * 2.5 ** 2)
}
// Beads repeat, so sums at equal steps are exact as soon as no harmonic is confused with a constant.
for (const n of [5, 6, 31]) near(error(Beads, n, 'midpoint'), 0)

for (const [name, profile, rule, order] of [
  ['Bell', Bell, 'midpoint', 2],
  ['Cone', Cone, 'midpoint', 2],
  ['Cone', Cone, 'left', 1],
]) {
  const found = Math.log2(error(profile, 100, rule) / error(profile, 200, rule))
  console.log(
    `${name}, ${rule}: error with 200 disks ${error(profile, 200, rule).toExponential(2)}, order ${found.toFixed(3)}`,
  )
  assert.ok(Math.abs(found - order) < 0.02)
}
console.log('volume of the bell', Bell.volume.toFixed(3))
near(Bell.volume, 19.731, 1e-4) // measured by the worklist from World's own disks
