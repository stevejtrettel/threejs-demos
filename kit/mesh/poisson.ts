import { kernels, type Apply, type Vector } from 'kit/math/discrete'
import type { Assembly } from './assembly.ts'

/** Solve Ku = b on a connected surface, for a load b with sum zero.
 *
 * K vanishes on constants. Adding the mean makes it invertible without
 * changing the gradient of the answer, so u is right up to a constant. K does
 * not depend on the size of the surface, so measure each vertex by its share
 * of the area. */
export function solveUpToConstant(
  { mass, area, diagonal, stiffness }: Assembly,
  load: Vector,
  tolerance: number,
) {
  const pinned: Apply = (u, out) => {
    stiffness(u, out)
    let mean = 0
    for (let i = 0; i < u.length; i++) mean += (u[i]! * mass[i]!) / area
    for (let i = 0; i < u.length; i++) out[i]! += (mean * mass[i]!) / area
  }
  return kernels.jacobi(pinned, diagonal).solve(load, tolerance)
}
