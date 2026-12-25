import type { Vector } from 'kit/math/discrete'
import { fan, find, head, opposite, outside, twin, type Halfedges } from './halfedges.ts'
import { triangleArea } from './triangle.ts'

/** The two triangles abc and bad beside the edge h from a to b. */
export function pairBeside(H: Halfedges, h: number) {
  if (!Number.isInteger(h) || h < 0 || h >= 2 * H.edges) throw new RangeError('Invalid halfedge')
  if (outside(H, h) || outside(H, twin(h))) throw new RangeError('Cannot flip a boundary edge')
  return {
    a: H.tail[h]!,
    b: head(H, h),
    c: opposite(H, h),
    d: opposite(H, twin(h)),
    faces: [H.face[h]!, H.face[twin(h)]!] as const,
  }
}

export type Pair = ReturnType<typeof pairBeside>

/** Find the pair to flip. A second edge between c and d would no longer be a
 * triangulation with distinct vertex pairs. */
export function flippable(H: Halfedges, h: number) {
  const pair = pairBeside(H, h)
  if (find(H, pair.c, pair.d) !== undefined) throw new RangeError('The new diagonal is already an edge')
  return pair
}

/** The sum of the vertex masses at a, b, c and d. */
export function massBeside(H: Halfedges, x: Vector, { a, b, c, d }: Pair) {
  let mass = 0
  for (const v of [a, b, c, d]) {
    for (const h of fan(H, v)) {
      if (!outside(H, h)) mass += triangleArea(x, v, head(H, h), opposite(H, h)) / 3
    }
  }
  return mass
}

/** How much area the two triangles gain when the diagonal ab becomes cd. */
export function areaGained(x: Vector, { a, b, c, d }: Pair) {
  return triangleArea(x, c, d, b) + triangleArea(x, d, c, a) - triangleArea(x, a, b, c) - triangleArea(x, b, a, d)
}

/** Flipping a fold changes the area, so keeping every vertex value changes
 * the integral. Among corrections at the four corners, the one with the
 * smallest mass-weighted square is a common offset. `mass` is the total mass
 * of the four corners after the flip. */
export function conservingOffset(x: Vector, u: Vector, { a, b, c, d }: Pair, mass: number) {
  const integral = (i: number, j: number, k: number) =>
    triangleArea(x, i, j, k) * (u[i]! + u[j]! + u[k]!) / 3
  const before = integral(a, b, c) + integral(b, a, d)
  const after = integral(c, d, b) + integral(d, c, a)
  return (before - after) / mass
}
