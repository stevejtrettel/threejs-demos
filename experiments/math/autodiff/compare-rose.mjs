// Optional Node benchmark. Pass a temporary npm prefix containing rose@0.4.10.
// Both backends accept the same flat inputs and write to preallocated outputs.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import { roseKernels } from './rose-kernels.mjs'
import { Dop853 } from '../../../kit/math/integrate/dop853.ts'
import { integrate } from '../../../kit/math/integrate/integrate.ts'
import { planarThreeBody } from '../../../kit/subjects/three-body/planar.ts'

const now = () => performance.now()
const start = now()
const { action, apply, formula, jacobian, emit, compileLinearization, taylor } =
  await import('kit/math/functions')
const { threeBody, torus, surfaceExpansion, objective, differential } = await import('./examples.ts')
const localLoaded = now()
const require = createRequire(resolve(process.argv[2] ?? '.', 'package.json'))
const r = await import(pathToFileURL(require.resolve('rose')))
const rose = roseKernels(r)
console.log(process.version, process.platform, process.arch)
console.log(
  'Module setup (ms), local including examples:',
  (localLoaded - start).toFixed(2),
  'Rose:',
  (now() - localLoaded).toFixed(2),
)

const list = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const masses = [3, 4, 5],
  x = [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0]
const v = list(12, Math.cos),
  w = list(12, Math.sin)
const field = threeBody(masses),
  other = rose.field(masses)
const linearize = compileLinearization(field)
const original = planarThreeBody(masses).system.rhs
const hand = (p, out) => original(0, p, out)
const at = (run, x, n) => {
  const out = new Float64Array(n)
  run(Float64Array.from(x), out)
  return out
}
function check(name, a, b, tol = 2e-11) {
  assert.equal(a.length, b.length)
  a.forEach((value, i) =>
    assert.ok(
      Math.abs(value - b[i]) <= tol * Math.max(1, Math.abs(b[i])),
      name + ' component ' + i + ': ' + value + ' vs ' + b[i],
    ),
  )
}
async function localCompile(f) {
  return (await import('data:text/javascript,' + encodeURIComponent(emit(f)))).default
}
async function roseCompile(f) {
  const compiled = await r.compile(f)
  return (x, out) => out.set(compiled(x))
}

// Alternate order to reduce drift. Time the same inputs and read outputs.
let sink = 0
function measure(name, pair, x, n, count = 20000) {
  const times = [[], []],
    input = Float64Array.from(x),
    out = new Float64Array(n)
  for (let round = 0; round < 12; round++)
    for (let j = 0; j < 2; j++) {
      const id = (j + round) % 2,
        run = pair[id]
      let sum = 0
      const t = now()
      for (let i = 0; i < count; i++) {
        input[0] = x[0] + (i % 64) * 1e-5
        run(input, out)
        sum += out[i % n]
      }
      const ns = ((now() - t) * 1e6) / count
      if (round >= 3) times[id].push(ns)
      sink += sum
    }
  const median = times.map((a) => a.sort((a, b) => a - b)[4])
  console.log(
    name.padEnd(24),
    ...median.map((t) => t.toFixed(1).padStart(11)),
    (median[1] / median[0]).toFixed(2).padStart(8) + 'x',
  )
  assert.ok(Number.isFinite(sink))
}

const setup = []
async function compare(name, input, n, local, external, reference, count) {
  const pair = [],
    costs = []
  for (const [build, compile] of [
    [local, localCompile],
    [external, roseCompile],
  ]) {
    const t = now()
    const run = await compile(build())
    at(run, input, n)
    costs.push(now() - t)
    pair.push(run)
  }
  setup.push([name, ...costs])
  for (let j = 0; j < 16; j++) {
    const p = input.map((a, i) => a + 0.04 * Math.sin(j * (i + 1)))
    const expected = at(reference, p, n)
    for (const run of pair) check(name, at(run, p, n), expected)
  }
  measure(name, pair, input, n, count)
  return pair
}
console.log('Warm medians (ns)'.padEnd(24), '   local JS    Rose Wasm    ratio')
const values = await compare(
  'field',
  x,
  12,
  () => threeBody(masses),
  () => rose.field(masses),
  hand,
)
function reference(mode, withValue = false) {
  return (p, out) => {
    const L = linearize(p.subarray(0, 12))
    if (withValue) out.set(L.value)
    L[mode](p.subarray(12), out.subarray(withValue ? 12 : 0))
  }
}
await compare(
  'push',
  [...x, ...v],
  12,
  () => action(field, 'push'),
  () => rose.variation(other, false),
  reference('push'),
)
await compare(
  'pull',
  [...x, ...w],
  12,
  () => action(field, 'pull'),
  () => rose.transpose(other),
  reference('pull'),
)
const both = await compare(
  'field and push',
  [...x, ...v],
  24,
  () => action(field, 'push', true),
  () => rose.variation(other, true),
  reference('push', true),
)
await compare(
  'Jacobian',
  x,
  144,
  () => jacobian(field),
  () => rose.matrix(other),
  (p, out) => {
    const L = linearize(p)
    for (let i = 0; i < 12; i++) {
      const seed = new Float64Array(12)
      seed[i] = 1
      L.pull(seed, out.subarray(i * 12, i * 12 + 12))
    }
  },
  20000,
)
const objectiveJet = taylor(objective, 2)
await compare(
  'Hessian action',
  [1, 2, 3, 4, 5, 6],
  3,
  () => action(differential(objective), 'push'),
  () => rose.hessian(),
  (p, out) => {
    const jet = objectiveJet.at(p.slice(0, 3))
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const alpha = list(3, (k) => Number(i === k) + Number(j === k))
        out[i] += jet.partial(...alpha)[0] * p[3 + j]
      }
  },
)
await compare(
  'torus quadratic jet',
  [0.4, 0.7],
  18,
  () => surfaceExpansion(torus),
  () => rose.torusJet(),
  taylor(torus, 2).run,
)

// Measure a minimal vector round trip and the same 32 numerical steps
// with one versus 32 crossings of the Rose boundary.
const V = r.Vec(12, r.Real)
measure('copy 12 doubles', [(x, out) => out.set(x), await roseCompile(r.fn([V], V, (x) => x))], x, 12)
const h = 0.001,
  steps = 32
const update = formula(field.source, field.target, (...y) => {
  const a = apply(field, ...y)
  const v = list(6, (i) => y[i + 6].add(a[i + 6].mul(h)))
  return [...list(6, (i) => y[i].add(v[i].mul(h))), ...v]
})
function repeat(run) {
  const temp = new Float64Array(12)
  return (x, out) => {
    for (let i = 0; i < steps; i += 2) {
      run(i === 0 ? x : out, temp)
      run(temp, out)
    }
  }
}
const loop = repeat(await localCompile(update))
const separate = repeat(await roseCompile(rose.steps(other, h, 1)))
const fused = await roseCompile(rose.steps(other, h, steps))
for (const kernel of [separate, fused]) check('32 steps', at(kernel, x, 12), at(loop, x, 12))
measure('32 steps, separate', [loop, separate], x, 12, 1500)
measure('32 steps, fused Rose', [loop, fused], x, 12, 1500)

// Lagrange relative equilibrium. Side 3, total mass 12, angular rate 2/3.
// Shift the triangle to its center of mass and rotate velocities by pi/2.
const q = [0, 0, 3, 0, 1.5, 1.5 * Math.sqrt(3)]
const center = list(2, (i) => masses.reduce((s, m, j) => s + m * q[2 * j + i], 0) / 12)
const pos = q.map((a, i) => a - center[i % 2])
const orbit = [...pos, ...pos.map((_, i) => ((i % 2 ? pos[i - 1] : -pos[i + 1]) * 2) / 3)]
function integrate(run, dimension) {
  const stepper = new Dop853({ dimension, rhs: (_, p, out) => run(p, out) }, { atol: 1e-12, rtol: 1e-12 })
  return (p, out) => {
    const solution = integrate(stepper, p, { from: 0, to: 3 * Math.PI })
    if (solution.kind !== 'complete') throw new Error(solution.reason)
    out.set(solution.y)
  }
}
const baseline = integrate(hand, 12)
check('return', at(baseline, orbit, 12), orbit, 1e-9)
for (const [name, runs, input] of [
  ['orbit', values, orbit],
  ['orbit and variation', both, [...orbit, ...v]],
]) {
  const pair = runs.map((run) => integrate(run, input.length))
  const a = at(pair[0], input, input.length),
    b = at(pair[1], input, input.length)
  check(name, a, b, 2e-9)
  check('return', a.slice(0, 12), orbit, 1e-9)
  if (input.length === 24) {
    const shift = (t) =>
      at(
        baseline,
        orbit.map((a, i) => a + t * v[i]),
        12,
      )
    const eps = 1e-6,
      plus = shift(eps),
      minus = shift(-eps)
    const delta = plus.map((y, i) => (y - minus[i]) / (2 * eps))
    check('orbit variation', a.slice(12), delta, 1e-5)
  }
  measure(name, pair, input, input.length, 30)
}
console.log('Build, compile and first call (ms), after module setup')
for (const [name, a, b] of setup) console.log(name.padEnd(24), a.toFixed(3), b.toFixed(3))
