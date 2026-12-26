// node demos/lotka-volterra/check.mjs
import assert from 'node:assert/strict'
import {
  average,
  conserved,
  equilibrium,
  fieldOn,
  fitted,
  orbit,
  outline,
  velocity,
} from './model.ts'

const cases = [
  [{ a: 1, b: 1, c: 1, d: 1 }, [2, 1]],
  [{ a: 1, b: 1, c: 1, d: 1 }, [0.05, 0.05]],
  [{ a: 2, b: 0.5, c: 0.3, d: 1.7 }, [4.5, 0.2]],
  [{ a: 0.5, b: 1.6, c: 0.3, d: 2 }, [3.5, 3.7]],
  [{ a: 0.3, b: 2, c: 2, d: 0.3 }, [0.1, 5]],
]
for (const [rates, start] of cases) {
  const solution = orbit(rates, start)
  const { period, at } = solution
  const H = conserved(rates, start)
  let drift = 0,
    slope = 0
  for (let k = 0; k <= 200; k++) {
    const t = (period * k) / 200
    drift = Math.max(drift, Math.abs(conserved(rates, at(t)) / H - 1))
    // The curve follows the arrows. Take the derivative of ln x and ln y by differences.
    const h = 1e-4 * Math.min(1, period),
      p = at(t),
      v = velocity(rates, p)
    if (k === 0 || k === 200) continue
    const [q, r] = [at(t + h), at(t - h)]
    for (const i of [0, 1])
      slope = Math.max(slope, Math.abs(Math.log(q[i] / r[i]) / (2 * h) - v[i] / p[i]))
  }
  const end = at(period * (1 - 1e-13))
  const gap = Math.hypot(end[0] - start[0], end[1] - start[1])
  // The curve that is drawn has no visible corners.
  const drawn = outline(solution)
  assert.ok(
    drawn.every(
      (p, i) => i === 0 || Math.hypot(p[0] - drawn[i - 1][0], p[1] - drawn[i - 1][1]) <= 0.05,
    ),
  )
  // Volterra's law: whatever the start, the average over a period is the equilibrium.
  const mean = average(solution),
    rest = equilibrium(rates)
  const miss = Math.hypot(mean[0] - rest[0], mean[1] - rest[1])
  console.log(
    `start ${start}: period ${period.toFixed(6)}, H changes by a factor 1 ± ${drift.toExponential(1)}, closes to ${gap.toExponential(1)},`,
    `average misses by ${miss.toExponential(1)}, slope by ${slope.toExponential(1)}`,
  )
  assert.ok(drift < 1e-8 && gap < 1e-7 && miss < 1e-6 && slope < 1e-3)
}

// Small orbits take 2π/√(ac), and the difference is of second order in their size.
const rates = { a: 1.3, b: 0.7, c: 0.4, d: 1.1 }
const [x, y] = equilibrium(rates)
const small = (2 * Math.PI) / Math.sqrt(rates.a * rates.c)
const [e1, e2] = [0.1, 0.05].map(s => orbit(rates, [x * (1 + s), y]).period - small)
console.log('period of small orbits, order', Math.log2(e1 / e2).toFixed(3))
assert.ok(Math.abs(Math.log2(e1 / e2) - 2) < 0.1)
assert.equal(orbit(rates, [x, y]).period, small)

// With 5 cells in [0, 5] the equilibrium (1.5, 1.5) is the middle of a cell, where the vector is zero.
const field = fitted(fieldOn({ a: 1.5, b: 1, c: 1.5, d: 1 }, 5, 5), 0.8)
assert.equal(field.filter(([, v]) => Math.hypot(...v) === 0).length, 1)
assert.ok(Math.abs(Math.max(...field.map(([, v]) => Math.hypot(...v))) - 0.8) < 1e-12)
