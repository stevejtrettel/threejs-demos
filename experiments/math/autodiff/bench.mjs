import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { action, jacobian, formula, compile, compileLinearization, emit, taylor } from 'kit/math/functions'
import { threeBody, chart, real, torus, surfaceExpansion, objective, hessianAction } from './examples.ts'
import { planarThreeBody } from '../../../kit/subjects/three-body/planar.ts'
import { jet } from './jets.mjs'
import { Dop853 } from '../../../kit/math/integrate/dop853.ts'
import { integrate } from '../../../kit/math/integrate/integrate.ts'
// Node-only harness. Evaluate standalone module text in memory for comparison.

let sink = 0
const samples = 7
function measure(name, run, x, m, reference, count = 50000) {
  const values = Float64Array.from(x),
    out = new Float64Array(m)
  const first = values[0]
  if (reference) {
    const wanted = new Float64Array(m)
    reference(values, wanted)
    run(values, out)
    out.forEach((a, i) =>
      assert.ok(Math.abs(a - wanted[i]) <= 1e-11 * Math.max(1, Math.abs(wanted[i])), name),
    )
  }
  function loop() {
    let sum = 0
    const start = performance.now()
    for (let i = 0; i < count; i++) {
      values[0] = first + (i % 64) * 0.00001
      run(values, out)
      sum += out[i % m]
    }
    const elapsed = performance.now() - start
    sink += sum
    return (elapsed * 1e6) / count
  }
  loop()
  loop()
  const times = Array.from({ length: samples }, loop).sort((a, b) => a - b)
  console.log(
    name.padEnd(36),
    times[3].toFixed(1).padStart(10),
    'ns   range',
    times[0].toFixed(1),
    times.at(-1).toFixed(1),
  )
}
async function compare(name, build, x, ref) {
  const start = performance.now()
  const f = build(),
    interpreted = compile(f)
  const ready = performance.now()
  const code = emit(f)
  const run = (await import('data:text/javascript,' + encodeURIComponent(code))).default
  run(Float64Array.from(x), new Float64Array(f.target.size))
  console.log(
    name,
    f.nodes.length,
    'nodes,',
    code.length,
    'bytes, build',
    (ready - start).toFixed(2),
    'ms, emit/import + first call',
    (performance.now() - ready).toFixed(2),
    'ms',
  )
  measure(name + ' interpreted', interpreted, x, f.target.size, ref)
  measure(name + ' emitted', run, x, f.target.size, ref ?? interpreted)
}
console.log(process.version, process.platform, process.arch)
const masses = [3, 4, 5],
  state = [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0]
const body = threeBody(masses),
  rhs = planarThreeBody(masses).system.rhs
const hand = (x, out) => rhs(0, x, out)
measure('three-body handwritten', hand, state, 12)
await compare('three-body value', () => threeBody(masses), state, hand)
const v = state.map((_, i) => Math.cos(i)),
  w = state.map((_, i) => Math.sin(i))
const at = compileLinearization(body)
const L = at(Float64Array.from(state))
for (const [mode, seed] of [
  ['push', v],
  ['pull', w],
]) {
  const saved = L[mode]
  measure('fixed point ' + mode, saved, seed, 12)
  const direction = Float64Array.from(seed)
  const fresh = (x, out) => at(x)[mode](direction, out)
  measure('new snapshot + ' + mode, fresh, state, 12, null, 5000)
  await compare(
    'one ' + mode,
    () => action(body, mode),
    [...state, ...seed],
    (x, out) => at(x.slice(0, 12))[mode](x.slice(12), out),
  )
}
await compare('full 12x12', () => jacobian(body), state)
await compare('Hessian action', () => hessianAction, [1, 2, 3, 4, 5, 6])
const torusPlan = taylor(torus, 2)
measure('torus full jet recurrence', torusPlan.run, [0.4, 0.7], 18)
await compare('torus full jet', () => surfaceExpansion(torus), [0.4, 0.7], torusPlan.run)
function handTorus(x, out) {
  const u = x[0],
    v = x[1]
  const c = Math.cos(u),
    s = Math.sin(u),
    a = Math.cos(v),
    b = Math.sin(v),
    r = 2 + a
  out[0] = r * c
  out[1] = -r * s
  out[2] = -b * c
  out[3] = (-r * c) / 2
  out[4] = b * s
  out[5] = (-a * c) / 2
  out[6] = r * s
  out[7] = r * c
  out[8] = -b * s
  out[9] = (-r * s) / 2
  out[10] = -b * c
  out[11] = (-a * s) / 2
  out[12] = b
  out[13] = 0
  out[14] = a
  out[15] = 0
  out[16] = 0
  out[17] = -b / 2
}
measure('torus handwritten', handTorus, [0.4, 0.7], 18, torusPlan.run)
for (const [name, f, k, p] of [
  ['field', body, 4, state],
  ['objective', objective, 6, [1, 2, 3]],
]) {
  for (const mode of ['full', 'path']) {
    const start = performance.now()
    const plan = taylor(f, k, mode)
    const x = mode === 'full' ? p : p.flatMap((t) => [t, 1, ...Array(k - 1).fill(0)])
    console.log(
      name,
      mode,
      'setup',
      (performance.now() - start).toFixed(2),
      'ms,',
      plan.scratchBytes,
      'scratch bytes,',
      plan.outputSize,
      'outputs',
    )
    measure(
      name + ' ' + mode,
      plan.run,
      x,
      plan.outputSize,
      null,
      mode === 'path' ? 5000 : name === 'field' ? 40 : 500,
    )
  }
}
const ref = (x, out) => {
  out[0] = jet(({ mul, exp }, [a, b]) => [exp(mul(a, b))], Array.from(x), 12).partial(6, 6)[0]
}
measure('sparse exp(xy) reference', ref, [0.1, 0.2], 1, null, 30)
const dense = taylor(
  formula(chart, real, (x, y) => [x.mul(y).exp()]),
  12,
)
const buffer = new Float64Array(dense.outputSize),
  idx = dense.slot(6, 6)
measure(
  'dense exp(xy) recurrence',
  (x, out) => {
    dense.run(x, buffer)
    out[0] = buffer[idx] * 720 ** 2
  },
  [0.1, 0.2],
  1,
  ref,
  1000,
)
assert.ok(Number.isFinite(sink))

function integration(run, dimension) {
  const stepper = new Dop853({ dimension, rhs: (_, x, out) => run(x, out) }, { atol: 1e-12, rtol: 1e-12 })
  return (x, out) => {
    const solution = integrate(stepper, x, { from: 0, to: 1 })
    if (solution.kind !== 'complete') throw new Error(solution.reason)
    out.set(solution.y)
  }
}
const generated = async (f) => (await import('data:text/javascript,' + encodeURIComponent(emit(f)))).default
const fused = action(body, 'push', true)
const baseline = integration(hand, 12)
measure('solve value, handwritten', baseline, state, 12, null, 200)
measure('solve value, interpreted', integration(compile(body), 12), state, 12, baseline, 200)
measure('solve value, emitted', integration(await generated(body), 12), state, 12, baseline, 200)
const combined = integration(await generated(fused), 24)
measure('solve value + push, emitted', combined, [...state, ...v], 24, null, 200)
measure(
  'solve value + push, interpreted',
  integration(compile(fused), 24),
  [...state, ...v],
  24,
  combined,
  100,
)
assert.ok(Number.isFinite(sink))
