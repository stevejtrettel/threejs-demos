// Design experiment only. Run from the root with ../choreographies@c93885a available.
// Compare representations of *the same accepted step* against stepper.interpolate.
// These are storage errors. This experiment does not measure integration error.
import assert from 'node:assert/strict'
import { Dop853 } from 'kit/math'
import { NBodySystem } from '../../../../choreographies/src/model/nbody.ts'
import { LeviCivitaPair } from '../../../../choreographies/src/regularize/levi-civita-pair.ts'
import { landAtTime, sAtTime } from '../../../../choreographies/src/regularize/physical-time.ts'
import { RegularizedStepper } from '../../../../choreographies/src/regularize/switching.ts'
import { SIMO, startState, system } from '../../../../choreographies/src/sections/figure-eight.ts'

const settings = { rtol: 1e-13, atol: 1e-13 }
const burrau = new NBodySystem({ masses: [3, 4, 5] })
const release = Float64Array.of(1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0)
const eight = SIMO.E

// Reconstruct a degree-seven polynomial from eight Chebyshev–Lobatto
// nodes, via barycentric interpolation. Use actual rounded sample times.
// An implementation would copy DOP853 coefficients directly.
function fit(stepper, a, b) {
  const nodes = Array.from({ length: 8 }, (_, j) => {
    const t = j === 7 ? b : a + (b-a) * (1-Math.cos(j*Math.PI/7))/2
    const y = new Float64Array(stepper.y.length)
    stepper.interpolate(t, y)
    return { u: (t-a)/(b-a), y }
  })
  const weights = nodes.map(({u}, i) => nodes.reduce(
    (w, p, j) => i === j ? w : w/(u-p.u), 1))
  assert.ok(weights.every(Number.isFinite))
  return (u, k) => {
    let sum = 0, den = 0
    for (const [i, node] of nodes.entries()) {
      if (u === node.u) return node.y[k]
      const w = weights[i] / (u-node.u)
      sum += w*node.y[k]
      den += w
    }
    return sum/den
  }
}

function measure(label, stepper, initial, end) {
  stepper.reset(0, initial)
  const rows = new Map()
  while (stepper.t < end) {
    const a = stepper.t, left = stepper.y.slice()
    assert.equal(stepper.step(end), 'ok')
    const b = stepper.t, right = stepper.y
    const chart = stepper.lastChart ? 'regularized' : 'Cartesian'
    if (!rows.has(chart)) rows.set(chart, { steps: 0, linear: 0, cubic: 0, degree7: 0 })
    const row = rows.get(chart)
    row.steps++
    const polynomial = fit(stepper, a, b)
    const reference = new Float64Array(12)
    for (let j = 1; j < 16; j++) {
      const t = a+(b-a)*j/16, u = (t-a)/(b-a), v = 1-u
      stepper.interpolate(t, reference)
      for (let k = 0; k < 6; k++) {
        const chord = v*left[k] + u*right[k]
        const cubic = v*v*(1+2*u)*left[k] + u*u*(1+2*v)*right[k]
          + (b-a)*u*v*(v*left[k+6] - u*right[k+6])
        row.linear = Math.max(row.linear, Math.abs(chord-reference[k]))
        row.cubic = Math.max(row.cubic, Math.abs(cubic-reference[k]))
        row.degree7 = Math.max(row.degree7, Math.abs(polynomial(u,k)-reference[k]))
      }
    }
  }
  for (const [chart, row] of rows) {
    assert.ok(Object.values(row).every(Number.isFinite))
    console.log(label, chart, row)
  }
  return rows
}

const orbit = measure('Figure eight', new Dop853(system, settings),
  startState(eight.x, eight.y), eight.period)
const encounter = measure('Burrau', new RegularizedStepper(burrau, settings), release, 20)
assert.ok(orbit.get('Cartesian').degree7 < 1e-12)
assert.ok(encounter.get('Cartesian').degree7 < 1e-12)
assert.ok(encounter.get('regularized').degree7 > 1e-9)

// Replay Burrau's regularized legs in their native variable s with the kit.
// The initial center of mass and total momentum are both zero. For another
// release we would also have to carry the motion of the center of mass.
const switching = new RegularizedStepper(burrau, settings)
switching.reset(0, release)
let inner, pair
const saved = []
while (switching.t < 20) {
  const chart = switching.chart
  if (chart && String(chart) !== String(switching.lastChart)) {
    const y = switching.y
    const energy = burrau.energy(y.subarray(0,6), y.subarray(6))
    pair = new LeviCivitaPair({ masses: [...burrau.masses], pair: chart, energy })
    const w = new Float64Array(pair.dimension)
    pair.fromCartesian(y, switching.t, w)
    inner = new Dop853(pair, settings)
    inner.reset(0, w)
  }
  assert.equal(switching.step(20), 'ok')
  if (!chart) continue
  assert.equal(inner.step(), 'ok')
  // Mirror the physical time limit on the last accepted step.
  if (inner.y[pair.timeIndex] > 20) {
    const scratch = new Float64Array(pair.dimension)
    assert.equal(landAtTime(inner, pair, 20, scratch), 'landed')
    assert.equal(switching.t, 20)
  } else assert.equal(inner.y[pair.timeIndex], switching.t)
  const a = inner.tPrev, b = inner.t
  const polynomial = fit(inner, a, b)
  const retained = {
    tPrev: a, t: b,
    interpolate(s, out) {
      for (let k = 0; k < out.length; k++) out[k] = polynomial((s-a)/(b-a), k)
    },
  }
  for (let j = 1; j < 16; j++) {
    const t = switching.tPrev + (switching.t-switching.tPrev)*j/16
    const y = new Float64Array(12)
    switching.interpolate(t, y)
    saved.push({ retained, pair, t, y })
  }
}

// Query only after reusing/resetting the working solvers. Reuse the original
// bracketed clock inversion on the reconstructed polynomials.
switching.reset(0, release)
let maxError = 0
for (const { retained, pair, t, y } of saved.reverse()) {
  const w = new Float64Array(pair.dimension), state = new Float64Array(12)
  const s = sAtTime(retained, pair, t, w)
  retained.interpolate(s, w)
  pair.toCartesian(w, state)
  for (let k = 0; k < 6; k++) maxError = Math.max(maxError, Math.abs(state[k]-y[k]))
}
assert.equal(saved.length, encounter.get('regularized').steps*15)
console.log('Burrau, retained in s', { queries: saved.length, maxError })
assert.ok(maxError < 1e-10)
