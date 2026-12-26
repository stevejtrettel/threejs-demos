// Checks the series by routes that share nothing with its formula: node demos/ten-epicycles/check.mjs
import assert from 'node:assert/strict'
import { chain, distance, elephant, fourierSeries, HIGHEST, rounded } from './model.ts'

const TURN = 2 * Math.PI

/** The polygon run through at constant speed, at `count` evenly spaced midpoints. */
function walk(loop, count) {
  const ends = [0]
  loop.forEach(([x, y], k) => {
    const [u, v] = loop[(k + 1) % loop.length]
    ends.push(ends[k] + Math.hypot(u - x, v - y))
  })
  let k = 0
  return Array.from({ length: count }, (_, j) => {
    const s = ((j + 0.5) / count) * ends.at(-1)
    while (ends[k + 1] < s) k++
    const part = (s - ends[k]) / (ends[k + 1] - ends[k])
    const [p, q] = [loop[k], loop[(k + 1) % loop.length]]
    return [p[0] + part * (q[0] - p[0]), p[1] + part * (q[1] - p[1])]
  })
}

/** The integral for c_n by the midpoint rule. */
function integral(samples, n) {
  let [x, y] = [0, 0]
  samples.forEach(([a, b], j) => {
    const angle = (-n * TURN * (j + 0.5)) / samples.length
    x += (a * Math.cos(angle) - b * Math.sin(angle)) / samples.length
    y += (a * Math.sin(angle) + b * Math.cos(angle)) / samples.length
  })
  return [x, y]
}

const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])

// The square with corners 1, i, −1, −i has c_n = 8/(πn)² when n ≡ 1 mod 4, and 0 otherwise.
const square = fourierSeries([
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
])
for (const { n, start } of square.circles) {
  const known = (n - 1) % 4 === 0 ? 8 / (Math.PI * n) ** 2 : 0
  assert(gap(start, [known, 0]) < 1e-14, `square, n = ${n}`)
}
console.log('square: |c_1| =', square.circles[0].radius, '= 8/π² =', 8 / Math.PI ** 2)

const loop = rounded(elephant)
const series = fourierSeries(loop)
for (const count of [2000, 20000, 200000]) {
  const samples = walk(loop, count)
  const errors = series.circles.map(({ n, start }) => gap(start, integral(samples, n)))
  console.log(`midpoint rule with ${count}: largest difference`, Math.max(...errors))
  if (count === 200000) assert(Math.max(...errors) < 1e-9)
}

// Parseval against the distance measured along the curve.
const samples = walk(loop, 20000)
for (const count of [1, 12, 2 * HIGHEST]) {
  const squares = samples.map(
    (p, j) => gap(p, chain(series, count, (TURN * (j + 0.5)) / 20000).at(-1)) ** 2,
  )
  const measured = Math.sqrt(squares.reduce((a, b) => a + b) / 20000 / series.spread)
  console.log(`${count} circles: Parseval`, distance(series, count), 'measured', measured)
  assert(Math.abs(measured - distance(series, count)) < 1e-6)
}
