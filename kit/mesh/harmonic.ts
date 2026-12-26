import { complete, failed } from 'kit/math'
import { kernels, type Apply, type Vector } from 'kit/math/discrete'
import type { MeshField } from 'kit/mesh-fields'
import { onBoundary, reaches } from './halfedges.ts'
import { edgeLaplacian } from './laplacian.ts'
import { assembly, values, type MeshMetric } from './metric.ts'

/** The harmonic function that agrees with u on the boundary. The values of u
 * inside are ignored.
 *
 * With `weights`, one positive number per edge, the value at each vertex inside
 * is instead the weighted average of its neighbors. Equal weights ignore the
 * shape of the surface and see only its connectivity, after Tutte (1963). */
export function harmonicExtension(
  g: MeshMetric,
  u: MeshField,
  { weights }: { weights?: Float64Array } = {},
) {
  const S = assembly(g)
  const H = S.connectivity
  if (weights && !(weights.length === H.edges && weights.every(w => w > 0 && w < Infinity)))
    throw new RangeError('Expected one positive weight per edge')
  const { diagonal, stiffness } = weights ? edgeLaplacian(H, weights) : S
  const n = g.mesh.vertices
  const boundary = Array.from({ length: n }, (_, v) => v).filter(v => onBoundary(H, v))
  // On a closed piece any constant would do, so there is no one answer.
  if (!reaches(H, boundary)) throw new RangeError('Every piece of the surface needs a boundary')

  const rim = new Float64Array(n)
  const given = values(g.mesh, u)
  for (const v of boundary) rim[v] = given[v]!
  function clearBoundary(w: Vector) {
    for (const v of boundary) w[v] = 0
  }
  // Write the answer as rim + w, with w zero on the boundary and Kw = −K rim inside.
  const load = new Float64Array(n)
  stiffness(
    rim.map(v => -v),
    load,
  )
  clearBoundary(load)
  const inside: Apply = (w, out) => {
    stiffness(w, out)
    clearBoundary(out)
  }
  const run = kernels.jacobi(inside, diagonal).solve(load, 1e-11)
  const { x: w, residual, iterations } = run
  const report = { residual, iterations }
  if (run.kind === 'failed') return { ...failed(run.reason), report }
  return { ...complete, solution: g.mesh.field(rim.map((v, i) => v + w[i]!)), report }
}
