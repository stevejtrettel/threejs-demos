import type { Vector } from 'kit/math/discrete'
import { grow, type Corners, type Split } from './change.ts'
import { fan, head, opposite, outside, type Halfedges } from './halfedges.ts'
import { area } from './triangle.ts'

/** How to change vertex values after a flip so that they keep their integral.
 *
 * The integral is Σ mᵢuᵢ, with mᵢ a third of the area around vertex i. Flipping
 * the edge of a fold changes the area, hence the masses of its four corners.
 * Among corrections at those corners, the one with the smallest mass-weighted
 * square adds the same number to each. H is the connectivity before the flip.
 * Throws if the flip leaves no area around the corners to hold the integral. */
export function keepIntegral(H: Halfedges, x: Vector, { a, b, c, d, faces }: Corners) {
  const corners = [a, b, c, d]
  const abc = area(x, a, b, c)
  const bad = area(x, b, a, d)
  const cdb = area(x, c, d, b)
  const dca = area(x, d, c, a)
  const massLost = [abc + bad - dca, abc + bad - cdb, abc - cdb - dca, bad - cdb - dca].map(m => m / 3)
  // The two new triangles count whole, since each has three of the corners.
  const mass = corners.reduce((sum, v) => sum + massAt(H, x, v, faces), cdb + dca)
  if (mass === 0 && massLost.every(m => m === 0)) return () => {}
  if (!(mass > 0 && Number.isFinite(mass))) throw new RangeError('The flip leaves no area to hold the integral')
  return (u: Vector) => {
    const lost = massLost.reduce((sum, m, k) => sum + m * u[corners[k]!]!, 0)
    for (const v of corners) u[v]! += lost / mass
  }
}

/** A third of the area around v, leaving out some triangles. */
function massAt(H: Halfedges, x: Vector, v: number, without: readonly number[]) {
  let mass = 0
  for (const h of fan(H, v)) {
    if (!outside(H, h) && !without.includes(H.face[h]!)) mass += area(x, v, head(H, h), opposite(H, h)) / 3
  }
  return mass
}

/** After a split, give the new vertex the average of the two ends. The surface
 * and the function on it are unchanged. Use a stride of 3 for positions.
 * The result may be the same array, or a longer one with room to spare. */
export function withMidpoint(values: Vector, { a, b, vertex }: Split, stride = 1) {
  const result = grow(values, stride * (vertex + 1))
  for (let k = 0; k < stride; k++) {
    result[stride * vertex + k] = (result[stride * a + k]! + result[stride * b + k]!) / 2
  }
  return result
}
