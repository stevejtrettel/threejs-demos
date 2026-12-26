// Run with node demos/field-sensor/check.mjs
import { medium, amplitude, source } from './model.ts'
import { prepare, solve, requireComplete } from 'kit/math/problems'
import { conjugateGradient } from 'kit/math/discrete'

const rows = []
for (const n of [8, 16, 32, 64, 128]) {
  const { A, field } = medium(n, 0)
  const { u, report } = field(1)
  const cg = solve(A.load(source), prepare(A, conjugateGradient()))
  const center = u.at(n / 2, n / 2)
  rows.push({
    n,
    center,
    residual: report.residual,
    discreteError: Math.abs(center - amplitude(n)),
    continuumError: Math.abs(center - 1),
    cgDifference: Math.abs(requireComplete(cg).at(n / 2, n / 2) - center),
  })
}
console.table(rows)

const start = performance.now()
const m = medium(64, 2)
const setup = performance.now()
const field = m.field(1)
const solved = performance.now()
let sum = 0
for (let j = 0; j < 100; j++)
  for (let i = 0; i < 100; i++) sum += field.read.evaluate([(i + 0.5) / 100, (j + 0.5) / 100])
const sampled = performance.now()
console.log('Variable conductivity', {
  setupMs: setup - start,
  solveMs: solved - setup,
  probesMs: sampled - solved,
  probes: 10000,
  mean: sum / 10000,
  solves: m.inverse.solves,
  report: field.report,
})
const sensor = [0.33, 0.72],
  h = 1e-4
const { forward, adjoint, forwardReport, adjointReport } = field.sensitivity(sensor)
const observed = t =>
  medium(64, 2 + t)
    .field(1)
    .read.evaluate(sensor)
const difference = (observed(h) - observed(-h)) / (2 * h)
console.log('Contrast derivative', {
  forward,
  adjoint,
  difference,
  forwardReport,
  adjointReport,
  solvesIncludingBase: m.inverse.solves,
  independentSolves: 2,
})
