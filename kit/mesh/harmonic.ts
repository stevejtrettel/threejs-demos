import type { Apply, Vector } from 'kit/math/discrete'
import type { MeshField } from 'kit/mesh-fields'
import { onBoundary, reaches } from './halfedges.ts'
import { jacobi } from './jacobi.ts'
import { assembly, values, type MeshMetric } from './metric.ts'

/** The harmonic function that agrees with u on the boundary. The values of u
 * inside are ignored. */
export function harmonicExtension(g: MeshMetric, u: MeshField) {
  const { connectivity: H, diagonal, stiffness } = assembly(g)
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
  stiffness(rim.map(v => -v), load)
  clearBoundary(load)
  const inside: Apply = (w, out) => {
    stiffness(w, out)
    clearBoundary(out)
  }
  const { x: w, status, ...report } = jacobi(inside, diagonal).solve(load, 1e-11)
  if (status !== 'converged') return { kind: 'failed' as const, reason: status, report }
  return { kind: 'complete' as const, solution: g.mesh.field(rim.map((v, i) => v + w[i]!)), report }
}
