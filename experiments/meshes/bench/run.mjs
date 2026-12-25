// node --expose-gc experiments/meshes/bench/run.mjs [level]
// Times are medians of CPU time on the main thread, so other programs running
// at the same time distort them less. Memory is what stays allocated after collection.
import { closedSurface, backwardEulerHeat as closedHeat, kernels } from 'kit/math/discrete'
import { prepare, solve, requireComplete } from 'kit/math/problems'
import { triangleMesh } from 'kit/mesh-fields'
import * as T from 'three-study/webgpu'
import { sphere } from '../common/shapes.ts'
import * as A from '../a/index.ts'
import * as B from '../b/index.ts'
import * as drawA from '../a/drawing.ts'
import * as drawB from '../b/drawing.ts'

const raw = sphere(Number(process.argv[2] ?? 6))
const n = raw.x.length / 3
console.log(n + ' vertices, ' + raw.faces.length / 3 + ' triangles')

function median(run, repeats = 9) {
  run()
  const times = []
  for (let i = 0; i < repeats; i++) {
    const start = process.threadCpuUsage()
    run()
    const { user, system } = process.threadCpuUsage(start)
    times.push((user + system) / 1000)
  }
  return times.sort((a, b) => a - b)[repeats >> 1]
}
function retained(make) {
  const used = () => {
    for (let i = 0; i < 4; i++) globalThis.gc?.()
    const { heapUsed, arrayBuffers } = process.memoryUsage()
    return heapUsed + arrayBuffers
  }
  const before = used()
  const kept = make()
  const bytes = used() - before
  return { kept, bytes }
}
const rows = []
function row(step, a, b, repeats) {
  const show = run => run ? median(run, repeats).toFixed(2) : '—'
  rows.push({ step, 'A (ms)': show(a), 'B (ms)': show(b) })
}

const mesh = triangleMesh(raw)
const g = A.meshMetric(mesh)
const C = A.connectivity(mesh)
const S = closedSurface(raw)
const H = B.halfedges(n, raw.faces)
row('Make the mesh', () => triangleMesh(raw), () => ({ x: raw.x.slice(), faces: raw.faces.slice() }))
row('Connectivity', () => A.connectivity(mesh), () => B.halfedges(n, raw.faces))
row('Metric, closed surface', () => A.meshMetric(mesh), () => closedSurface(raw), 5)
row('Metric, any surface', () => A.meshMetric(mesh), () => {
  const E = B.halfedges(n, raw.faces)
  return B.laplacian(E, B.cotangentWeights(E, B.edgeLengths(E, raw.x)).weights)
}, 5)

const ua = A.sample(mesh, x => x), ub = S.sample(x => x)
const heatA = prepare(g, A.backwardEulerHeat({ dt: 0.025 })), heatB = prepare(S, closedHeat({ dt: 0.025 }))
row('One heat step', () => requireComplete(solve({ initial: ua, steps: 1 }, heatA)),
  () => requireComplete(solve({ initial: ub, steps: 1 }, heatB)), 3)
const assembled = kernels.assemble(raw)
row('Distance', () => requireComplete(A.distance(g, 0)), () => requireComplete(B.heatDistance(assembled, 0)), 1)

const values = ub.coefficients()
row('Flip and carry heat', () => A.flip(C, 0).conserve(ua), () => B.conserve(B.flip(H, 0), raw.x, values))
const flips = Array.from({ length: 100 }, (_, k) => 194 * k)
function flipInPlace(H, values) {
  for (const h of flips) B.conserve(B.flip(H, h), raw.x, values)
}
const perEdit = median(() => {
  const edit = A.flip(A.connectivity(mesh), 0)
  edit.conserve(ua)
}, 5)
rows.push({ step: '100 flips in a row', 'A (ms)': (100 * perEdit).toFixed(0) + ' (100 × one)', 'B (ms)': median(() => flipInPlace(H, values)).toFixed(2) })
// The recommended mixture: edit in place, then make one new mesh and field.
row('100 flips, then one new mesh', () => {
  const E = B.halfedges(n, raw.faces)
  const u = ua.coefficients()
  flipInPlace(E, u)
  triangleMesh({ x: raw.x, faces: B.triangles(E) }).field(u)
}, undefined, 5)
row('Mesh to solve on after an edit', () => A.meshMetric(mesh), () => closedSurface({ x: raw.x, faces: B.triangles(H) }), 5)

const material = new T.MeshStandardNodeMaterial()
const makeA = () => drawA.meshDrawing(mesh, { material, fields: { u: ua }, edges: 'black' })
const makeB = () => drawB.meshDrawing(raw, { material, vertex: { u: values } })
const a = makeA(), b = makeB()
row('Make the drawing', makeA, makeB, 5)
row('New colors', () => a.show(mesh, { u: ua }), () => b.recolor({ vertex: { u: values } }))
console.table(rows)

function gpuBytes(drawing) {
  const buffers = new Set()
  for (const geometry of [drawing.geometry, drawing.lines?.geometry]) {
    if (!geometry) continue
    for (const attribute of [...Object.values(geometry.attributes), geometry.index]) {
      if (attribute) buffers.add(attribute.array)
    }
  }
  return [...buffers].reduce((sum, array) => sum + array.byteLength, 0)
}
const mb = bytes => (bytes / 1e6).toFixed(2)
const size = make => mb(retained(make).bytes)
console.table([
  { memory: 'Mesh', 'A (MB)': size(() => triangleMesh(raw)), 'B (MB)': size(() => ({ x: raw.x.slice(), faces: raw.faces.slice() })) },
  { memory: 'Connectivity', 'A (MB)': 'in the metric', 'B (MB)': size(() => B.halfedges(n, raw.faces)) },
  { memory: 'Metric', 'A (MB)': size(() => A.meshMetric(mesh)), 'B (MB)': size(() => closedSurface(raw)) },
  { memory: 'One field', 'A (MB)': size(() => A.sample(mesh, x => x)), 'B (MB)': size(() => S.sample(x => x)) },
  { memory: 'Drawing buffers', 'A (MB)': mb(gpuBytes(a)), 'B (MB)': mb(gpuBytes(b)) },
])
