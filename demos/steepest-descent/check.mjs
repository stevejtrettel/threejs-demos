// node demos/steepest-descent/check.mjs
import assert from 'node:assert/strict'
import { downhill, heights, landscape } from './model.ts'

for (const [name, height] of Object.entries(heights)) {
  const land = landscape(height, 2, 1.5)
  // The gradient against central differences of the height.
  let slope = 0
  for (const [x, y] of [
    [0.3, -1.2],
    [2.2, 1.7],
    [-4, 3],
    [0, 0],
  ]) {
    const h = 1e-5,
      { gradient } = land.at([x, y])
    slope = Math.max(
      slope,
      Math.abs((land.at([x + h, y]).z - land.at([x - h, y]).z) / (2 * h) - gradient[0]),
      Math.abs((land.at([x, y + h]).z - land.at([x, y - h]).z) / (2 * h) - gradient[1]),
    )
  }
  // Along the path the height falls at the rate |∇f|², so the fall is the integral of |∇f|². Simpson's rule.
  const path = land.descend([0.83, 0.4])
  const n = 4000,
    dt = path.time / n
  let fall = 0
  let last = Infinity
  for (let i = 0; i <= n; i++) {
    const { z, gradient } = land.at(path.at(i * dt))
    fall += ((i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.hypot(...gradient) ** 2 * dt) / 3
    assert.ok(z <= last + 1e-12, 'the path never climbs')
    last = z
  }
  const error = Math.abs(land.at(path.at(0)).z - last - fall)
  const end = land.at(path.at(path.time))
  console.log(
    `${name}: gradient within ${slope.toExponential(1)}, fall within ${error.toExponential(1)},`,
    `ends at (${path.at(path.time).map(t => t.toFixed(4))}) with slope ${Math.hypot(...end.gradient).toExponential(1)}`,
  )
  assert.ok(slope < 1e-7 && error < 1e-5)
}

// The valley can be solved by hand: x falls like exp(-at/20) and y like exp(-abt/20).
const [a, b] = [3, 2]
const valley = landscape(heights.Valley, a, b).descend([4, -3])
let miss = 0
for (let t = 0; t < valley.time; t += 0.25) {
  const [x, y] = valley.at(t)
  miss = Math.max(
    miss,
    Math.hypot(x - 4 * Math.exp((-a * t) / 20), y + 3 * Math.exp((-a * b * t) / 20)),
  )
}
console.log('distance from the exact path in the valley', miss.toExponential(1))
assert.ok(miss < 1e-7)

// Which well a ball reaches is decided by the sign of x. On the ridge it stops at the pass.
const wells = landscape(heights['Two wells'], 2, 1.5)
const end = start => {
  const path = wells.descend(start)
  return path.at(path.time)
}
const [right, left] = [end([0.1, 2]), end([-0.1, 2])]
assert.ok(right[0] > 1.5 && Math.abs(right[1]) < 1e-2)
assert.ok(Math.abs(left[0] + right[0]) < 1e-6)
assert.ok(Math.hypot(...end([0, 2])) < 1e-2)
assert.equal(wells.descend([0, 0]).time, 0)

// Upside down, the valley is a ridge. The path runs off the map and stops at its edge.
const off = landscape(heights.Valley, -2, 1.5).descend([3, 0])
assert.ok(Math.abs(off.at(off.time)[0] - 5) < 1e-6)

// Arrows stand on a lattice and point straight down the slope. The pass is one
// of its points, and there the vector is exactly zero.
const field = downhill(wells, 0.5, -3)
assert.equal(field.length, 19 * 15)
assert.deepEqual(
  field.filter(([, v]) => v.every(t => t === 0)).map(([p]) => p),
  [[0, 0, -3]],
)
for (const [p, v] of field) {
  const [fx, fy] = wells.at(p).gradient
  assert.ok(
    p[2] === -3 &&
      v[2] === 0 &&
      v[0] * fx + v[1] * fy <= 0 &&
      Math.abs(v[0] * fy - v[1] * fx) < 1e-12,
  )
}
