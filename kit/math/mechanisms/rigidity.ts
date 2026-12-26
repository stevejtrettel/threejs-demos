import { Matrix } from '../linear/matrix.ts'
import { add, dot, type BarEquations, type Vector } from './equations.ts'
import type { Skeleton } from './graph.ts'
import type { KineticMetric } from './kinetic.ts'

/** The rigidity matrix J, with a row for each bar and a column for each free
 * coordinate. free[p] is the place of column p in a pose. */
export function rigidityMatrix(
  { dimension, pinned, bars }: Skeleton,
  equations: BarEquations,
  pose: Vector,
) {
  const free = Array.from(pose.keys()).filter(i => !pinned[Math.floor(i / dimension)])
  const u = equations.directions(pose)
  const J = new Matrix(bars.length, free.length)
  for (let e = 0; e < bars.length; e++) {
    const unit = new Float64Array(bars.length)
    unit[e] = 1
    const row = equations.forces(u, unit)
    free.forEach((i, p) => J.set(e, p, row[i]!))
  }
  return { J, free }
}

/** What J says about a pose, from one pivoted QR factorization of Jᵀ. A row
 * counts as dependent when removing the others leaves less than the tolerance. */
export function rigidity(
  skeleton: Skeleton,
  equations: BarEquations,
  pose: Vector,
  tolerance: number,
) {
  const { J, free } = rigidityMatrix(skeleton, equations, pose)
  const factors = J.transpose().qr({ rtol: tolerance })
  const { rank } = factors

  return {
    rank,
    /** All bars, with the most independent first. */
    order: factors.permutation,
    /** A basis for the velocities that stretch no bar. Beyond its first `rank`
     * columns, Q is orthogonal to every row of J. */
    kernel() {
      return Array.from({ length: free.length - rank }, (_, j) => {
        const column = factors.applyQ(free.map((_, p) => Number(p === rank + j)))
        const v = new Float64Array(pose.length)
        free.forEach((i, p) => {
          v[i] = column.get(p)
        })
        return v
      })
    },
    /** A basis for the s with Jᵀs = 0. */
    stresses: () => factors.kernel().map(s => s.data),
  }
}

/** Gram–Schmidt in the kinetic metric. A vector that depends on the ones before
 * it is dropped. The second pass removes the rounding error of the first. */
export function orthonormal(metric: KineticMetric, vectors: readonly Vector[]) {
  const basis: Vector[] = []
  for (let v of vectors) {
    const before = Math.sqrt(dot(metric.lower(v), v))
    for (let pass = 0; pass < 2; pass++) {
      for (const e of basis) v = add(v, -dot(metric.lower(e), v), e)
    }
    const length = Math.sqrt(dot(metric.lower(v), v))
    if (length > 1e-8 * before) basis.push(v.map(x => x / length))
  }
  return basis
}
