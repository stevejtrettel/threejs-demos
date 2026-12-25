// node experiments/math/mesh-edits/run.mjs [level, from 5 up]
// Times are medians of CPU time on the main thread, so that other programs
// running at the same time distort them less.
import { connectivity, flip, meshEdits, meshMetric, sample } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { flipCorners, flipEdge } from '../../../kit/mesh/change.ts'
import { halfedgesOf } from '../../../kit/mesh/connectivity.ts'
import { copy, faceList } from '../../../kit/mesh/halfedges.ts'
import { keepIntegral } from '../../../kit/mesh/transfer.ts'
import { sphere } from '../../../demos/ddg/mesh.ts'

const mesh = triangleMesh(sphere(Number(process.argv[2] ?? 6)))
const u = sample(mesh, x => 1 + x)
const C = connectivity(mesh)
const chosen = Array.from({ length: 100 }, (_, k) => 194 * k)
const g = meshMetric(mesh)
console.log(mesh.vertices + ' vertices, ' + mesh.triangles + ' triangles')

function median(run, repeats = 9) {
  run()
  const times = Array.from({ length: repeats }, () => {
    const start = process.threadCpuUsage()
    run()
    const { user, system } = process.threadCpuUsage(start)
    return (user + system) / 1000
  })
  return times.sort((a, b) => a - b)[repeats >> 1].toFixed(2)
}

function oneAtATime(count) {
  let D = C, heat = u
  for (const h of chosen.slice(0, count)) {
    const edit = flip(D, h)
    heat = edit.conserve(heat)
    D = connectivity(edit.after)
  }
  return heat
}
function together(start = C) {
  const work = meshEdits(start, { conserve: { heat: u } })
  for (const h of chosen) work.flip(h)
  return work.finish().fields.heat
}
/** The same program with loose arrays, which the author must keep together. */
function looseArrays() {
  const { x } = mesh.geometry(), heat = u.coefficients(), H = copy(halfedgesOf(C))
  for (const h of chosen) {
    keepIntegral(H, x, flipCorners(H, h))(heat)
    flipEdge(H, h)
  }
  return triangleMesh({ x, faces: faceList(H) }).field(heat)
}

const heat = together()
console.log('Heat lost in 100 flips', meshMetric(heat.mesh).integral(heat) - g.integral(u))
const kept = meshEdits(C, { interpolate: { heat: u } })
for (const h of chosen) kept.flip(h)
const { mesh: after, fields } = kept.finish()
console.log('Heat lost if vertex values stay', meshMetric(after).integral(fields.heat) - g.integral(u))
const same = looseArrays().coefficients().every((v, i) => v === heat.at(i))
console.log('Same values from loose arrays:', same)
console.table({
  'connectivity': median(() => connectivity(mesh)),
  'metric': median(() => meshMetric(mesh), 5),
  'one flip, carrying heat': median(() => flip(C, 0).conserve(u)),
  '100 flips, a new mesh each time (100 × one)': (100 * median(() => oneAtATime(1), 5)).toFixed(0),
  '100 flips with meshEdits': median(() => together()),
  '100 flips with loose arrays': median(looseArrays),
  '100 flips, starting from the mesh': median(() => together(connectivity(mesh))),
})
