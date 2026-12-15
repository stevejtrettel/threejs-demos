// Reproducible numerical checks and work counts. No browser or sibling dependency.
import { performance } from 'node:perf_hooks'
import { square, one, zero } from './elliptic.ts'
import { experiment } from './author.ts'
import { polygon } from './stable.ts'
import { fifthMaximum } from './maximum.ts'

console.log(process.version, process.platform, process.arch)
const tables = []
const mode = (x, y) => Math.sin(Math.PI * x) * Math.sin(Math.PI * y)
for (const n of [8, 16, 32, 64, 128]) {
  const g = square(n)
  const u = g.solve({ k: one, f: mode })
  const center = u(0.5, 0.5)
  const exact = 1 / (8 * n * n * Math.sin(Math.PI / (2 * n)) ** 2)
  const { response, grid } = experiment(n)
  const L = response.linearize(0.4)
  const derivative = L.pull(1)
  const delta = L.push(1)
  const stats = grid.stats()
  tables.push({
    n,
    unknowns: (n - 1) ** 2,
    discrete: Math.abs(center - exact),
    continuum: Math.abs(center - 1 / (2 * Math.PI ** 2)),
    derivative,
    pairing: Math.abs(derivative - delta),
    solves: stats.solves,
    iterations: stats.iterations,
    residual: stats.worstResidual,
  })
}
console.table(tables)
const grid = square(64)
const measurement = grid.response([
  { x: 0.312, y: 0.46, weight: 0.7 },
  { x: 0.578, y: 0.793, weight: 0.3 },
])
const m = { k: (x, y) => 1 + x * y, f: one }
const directions = Array.from({ length: 32 }, (_, i) => (x, y) => Math.cos((i + 1) * x + 3 * y))
const L = measurement.linearize(m)
function timed(fn) {
  const before = grid.stats().solves,
    t = performance.now()
  const values = fn()
  return { ms: performance.now() - t, solves: grid.stats().solves - before, values }
}
function compare() {
  const adj = timed(() => {
    const c = L.pull(1)
    return directions.map((dk) => c.k(dk))
  })
  const fwd = timed(() => directions.map((dk) => L.push({ k: dk, f: zero })))
  const error = Math.max(...fwd.values.map((v, i) => Math.abs(v - adj.values[i])))
  if (!(error < 1e-10)) throw Error('Pairing error')
  return { pushMs: fwd.ms, pullMs: adj.ms, pushSolves: fwd.solves, pullSolves: adj.solves, error }
}
compare()
const times = Array.from({ length: 5 }, compare)
const median = (key) => times.map((t) => t[key]).sort((a, b) => a - b)[2]
console.log(
  '32 changes to conductivity after one base solve',
  Object.fromEntries(Object.keys(times[0]).map((k) => [k, median(k)])),
)
const F = fifthMaximum(),
  s = 1.1,
  orbit = F.orbit.linearize(s),
  t = orbit.value.time
console.log('Orbit', {
  s,
  t,
  timeRate: orbit.push(1).time,
  error: Math.abs(t - (9 * Math.PI) / (2 - s * s) ** 1.5),
  integrations: F.integrations(),
})
console.table(
  [1, 2, 3, 4, 6, 8].map((n) => {
    const P = polygon(n),
      { inner, outer } = P.areas(0, 0)
    return { n, inner, outer, curvature: 2 * P.prepareInnerSeries(2)(0, 0, 1, 0).coefficients[2] }
  }),
)
