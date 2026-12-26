// node demos/riemann-convergence/check.mjs
import assert from 'node:assert/strict'
import { bars, counts, examples, MOST } from './model.ts'

const list = counts(100)
assert.equal(list[0], 1)
assert.equal(list.at(-1), MOST)
assert.ok(list.every((n, i) => i === 0 || n >= list[i - 1]))

// The bars that are drawn, against a fine Simpson sum for the smooth function.
const { f, integral } = examples.Smooth
const steps = 2000,
  h = 10 / steps
let simpson = 0
for (let i = 0; i <= steps; i++)
  simpson += ((i === 0 || i === steps ? 1 : i % 2 ? 4 : 2) * f(0.7)(-5 + i * h) * h) / 3
assert.ok(Math.abs(simpson - integral(0.7)) < 1e-10)
for (const n of [1, 7, 1000]) {
  const { boxes, sum } = bars(f(0.7), n, 'midpoint', [0, 1])
  const area = boxes.reduce((A, [[x0], [x1, y]]) => A + (x1 - x0) * y, 0)
  assert.ok(boxes.length === n && Math.abs(area - sum) < 1e-12)
}

// Fit a line to log(error) against log(n). At a jump the error depends on
// where the jump falls in its bar, so use the largest over many times.
const sizes = [100, 200, 400, 800]
function order(name, rule) {
  const errors = sizes.map(n => {
    let worst = 0
    for (let t = 0.05; t < 6; t += 0.05) {
      worst = Math.max(
        worst,
        Math.abs(bars(examples[name].f(t), n, rule, [0, 1]).sum - examples[name].integral(t)),
      )
    }
    return worst
  })
  return Math.log2(errors[0] / errors[3]) / 3
}
for (const [name, rule, expected] of [
  ['Smooth', 'midpoint', 2],
  ['Smooth', 'left', 1],
  ['Smooth', 'right', 1],
  ['Corner', 'midpoint', 2],
  ['Jump', 'midpoint', 1],
]) {
  const found = order(name, rule)
  console.log(`${name}, ${rule}: order ${found.toFixed(3)}`)
  assert.ok(Math.abs(found - expected) < 0.05)
}
