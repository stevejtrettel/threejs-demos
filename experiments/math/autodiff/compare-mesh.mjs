// Usage: node compare-mesh.mjs /path/to/temporary/npm-prefix
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { sphere } from '../../../demos/ddg/mesh.ts'
import { valueAndGradient, emitElementSum, emit } from 'kit/math/functions'
import { triangleArea, wholeArea, assembleArea } from './mesh-energy.ts'
import { check, cotangent, deform, compileJS, handwritten } from './mesh-checks.mjs'
import { roseMesh } from './rose-mesh.mjs'

const require = createRequire(resolve(process.argv[2] ?? '.', 'package.json'))
const r = await import(pathToFileURL(require.resolve('rose')))
const now = () => performance.now()
const start = now()
const graph = valueAndGradient(triangleArea())
const compiled = await compileJS(graph)
compiled(Float64Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), new Float64Array(10))
const buildMs = now() - start
const startFused = now()
const source = emitElementSum(triangleArea(), 3)
const fused = (await import('data:text/javascript,' + encodeURIComponent(source))).default
fused(9, Uint32Array.of(0, 1, 2))(Float64Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), new Float64Array(9))
const buildFusedMs = now() - startFused
let sink = 0

// Rotate the order across rounds. Each backend sees identical perturbations.
// Output buffers are caller-owned and already allocated before timing.
function measure(runs, x, faces) {
  const out = new Float64Array(x.length),
    first = x[0]
  const count = Math.max(2, Math.ceil(100000 / faces))
  const times = runs.map(() => [])
  for (let round = 0; round < 12; round++)
    for (let j = 0; j < runs.length; j++) {
      const id = (round + j) % runs.length,
        run = runs[id]
      const start = now()
      let sum = 0
      for (let i = 0; i < count; i++) {
        x[0] = first + (i % 16) * 1e-6
        sum += run(x, out) + out[i % x.length]
      }
      const elapsed = ((now() - start) * 1000) / count
      if (round >= 3) times[id].push(elapsed)
      sink += sum
      x[0] = first
    }
  return times.map((samples) => samples.sort((a, b) => a - b)[4])
}

function descent(run, n, h, steps) {
  const g = new Float64Array(n)
  return (x, out) => {
    out.set(x)
    for (let k = 0; k < steps; k++) {
      run(out, g)
      for (let i = 0; i < n; i++) out[i] -= h * g[i]
    }
    return out[0]
  }
}

const rows = [],
  iterations = []
for (let level = 1; level <= 6; level++) {
  const mesh = deform(sphere(level))
  const { x, faces } = mesh,
    n = x.length,
    count = faces.length / 3
  const ref = cotangent(mesh)
  const out = new Float64Array(n)
  const t = now()
  const local = assembleArea(compiled, n, faces)
  local.run(x, out)
  const localMs = now() - t
  const begin = now()
  const indexed = fused(n, faces)
  indexed(x, out)
  const fusedMs = now() - begin
  const u = now()
  const rose = await roseMesh(r, n, faces)
  rose.run(x, out)
  const roseMs = now() - u
  const runs = [handwritten(faces), local.run, indexed, rose.run]
  const errors = runs.map((run) => check(run, x, ref))
  const copy = await rose.roundTrip()
  copy(x, out)
  assert.deepEqual(out, x)
  const [handUs, jsUs, fusedUs, roseUs, copyUs] = measure([...runs, copy], x, count)
  rows.push({
    n,
    count,
    handUs,
    jsUs,
    fusedUs,
    roseUs,
    copyUs,
    localMs,
    fusedMs,
    roseMs,
    wasmBytes: rose.wasmBytes,
    jsScratch: local.scratchBytes,
    maxRelative: Math.max(...errors),
  })
  if (process.argv.includes('--descent') && level >= 3 && level <= 5) {
    const h = 0.01,
      steps = 8,
      batch = await rose.descent(h, steps)
    const js = descent(indexed, n, h, steps)
    const separate = descent(rose.run, n, h, steps)
    const expected = new Float64Array(n)
    descent(handwritten(faces), n, h, steps)(x, expected)
    const finalArea = handwritten(faces)(expected, out)
    assert.ok(finalArea < ref.area)
    const methods = [js, separate, batch.iterate]
    for (const method of methods) {
      method(x, out)
      assert.ok(out.every((value, i) => Math.abs(value - expected[i]) < 1e-12))
    }
    const [local, individual, grouped] = measure(methods, x, count * steps)
    iterations.push({ n, h, steps, local, individual, grouped, wasmBytes: batch.wasmBytes })
  }
}
assert.ok(Number.isFinite(sink))
const unrolled = []
for (let level = 0; level <= 4; level++) {
  const { x, faces } = sphere(level)
  const report = { n: x.length }
  try {
    const whole = wholeArea(x.length, faces)
    report.valueNodes = whole.nodes.length
    const reverse = valueAndGradient(whole)
    report.reverseNodes = reverse.nodes.length
    report.bytes = emit(reverse).length
  } catch (error) {
    if (error.message !== 'Expression budget exceeded') throw error
    report.limit = report.valueNodes ? 'reverse' : 'value'
  }
  unrolled.push(report)
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      buildMs,
      buildFusedMs,
      fusedBytes: source.length,
      nodes: graph.nodes.length,
      bytes: emit(graph).length,
      rows,
      unrolled,
      iterations,
    },
    null,
    2,
  ),
)
