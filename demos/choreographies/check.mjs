// node demos/choreographies/check.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Dop853, record } from 'kit/math'
import { angularMomentum, dance, gravity, readOrbits } from './model.ts'

const orbits = readOrbits(readFileSync(new URL('orbits.txt', import.meta.url), 'utf8'))
assert.equal(orbits.length, 345)

let reach = 0
const gaps = []
const still = []
for (const orbit of orbits) {
  // Every orbit in the table is scaled to have energy -1/2.
  assert.ok(Math.abs(gravity.energy(Float64Array.from(orbit.start)) + 1 / 2) < 1e-14)
  if (Math.abs(angularMomentum(orbit)) < 1e-7) still.push(orbit.number)
  const motion = dance(orbit)
  gaps.push([motion.gap, orbit.number])
  for (let i = 0; i < 300; i++)
    reach = Math.max(reach, Math.hypot(...motion.place((motion.period * i) / 300)))
}
gaps.sort((a, b) => b[0] - a[0])
console.log('largest gaps', gaps.slice(0, 3), 'farthest point', reach)
console.log('no angular momentum', still)
assert.deepEqual(still, [1])
assert.ok(gaps[0][0] < 1e-5)

// The figure eight, followed without symmetry for a whole period.
const solver = new Dop853(gravity.system, { rtol: 1e-13, atol: 1e-13 })
const eight = dance(orbits[0])
const whole = record(solver, orbits[0].start, { from: 0, to: eight.period }).trajectory
let miss = 0
for (let i = 0; i <= 100; i++) {
  const t = (eight.period * i) / 100
  const y = whole.evaluate(t)
  // The third mass is one delay ahead of the first.
  for (const [mass, lead] of [
    [0, 0],
    [2, 1],
    [1, 2],
  ]) {
    const [px, py] = eight.place(t + lead * eight.delay)
    miss = Math.max(miss, Math.hypot(px - y[2 * mass], py - y[2 * mass + 1]))
  }
}
console.log('figure eight, symmetry against a whole period', miss)
// The table gives the eight to about eight digits, and the error grows.
assert.ok(miss < 1e-6)
