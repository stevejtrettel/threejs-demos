import type { Triple } from '../domain.ts'
import { cross, dot, scale } from '../points.ts'
import { reflectionGroup, type ReflectionGroup } from './reflections.ts'
import { spaceForm, type Mirror, type SpacePoint } from './space.ts'

const wallNumbers = [0, 1, 2, 3]

/** A tetrahedron whose mirror images fill space, with the group of its reflections.
 * Its center is the origin, at the same distance from every wall. */
export interface ReflectionTetrahedron extends ReflectionGroup<3> {
  /** Corner i is opposite wall i, where the other three walls meet. A corner at
   * infinity is null. */
  readonly corners: readonly (SpacePoint<3> | null)[]
}

/** The tetrahedron with walls 0, 1, 2 and 3 that meet at angles π/m. The list gives m
 * for the pairs 01, 12, 23, 02, 13 and 03, and the last three are 2 if left out.
 *
 *     reflectionTetrahedron([5, 3, 4])
 *
 * This is a piece of the honeycomb {5, 3, 4}: dodecahedra {5, 3}, four around each
 * edge. Its corners are a vertex of the honeycomb and the middles of an edge, a face
 * and a cell. The angles decide the space: [3, 3, 5] is on the unit sphere, [4, 3, 4]
 * in flat space, and [5, 3, 4] in hyperbolic space.
 */
export function reflectionTetrahedron(orders: readonly number[]): ReflectionTetrahedron {
  const products = wallProducts(orders)
  const name = `[${orders.join(', ')}]`

  const cofactors = wallNumbers.map(i => wallNumbers.map(j => cofactor(products, i, j)))
  const determinant = dot(products[0]!, cofactors[0]!)
  const curvature = Math.abs(determinant) < 1e-12 ? 0 : Math.sign(determinant)

  // Corner i is a point if the other walls make a finite group, and at infinity if
  // they make a flat one. The matrix of their products is then singular.
  const corner = (i: number) => cofactors[i]![i]!
  if (wallNumbers.some(i => corner(i) < -1e-12)) {
    throw new RangeError(`${name} has a corner beyond infinity`)
  }
  if (curvature >= 0 && wallNumbers.some(i => corner(i) < 1e-12)) {
    throw new RangeError(`${name} does not bound a tetrahedron`)
  }

  // Let s = sn(r) for the radius r of the inscribed sphere. The wall in the direction
  // of the unit vector n is [-s, cs(r) n], so two walls have the product
  // ks² + (1 - ks²) n·n'. The four vectors n lie in space, so the matrix of all n·n' is
  // singular. That happens when ks² is the determinant over the sum of the cofactors.
  const bend = curvature === 0 ? 0 : determinant / cofactors.flat().reduce((sum, x) => sum + x, 0)
  const s = curvature === 0 ? 1 : Math.sqrt(bend / curvature)
  const normals = vectorsWith(products.map(row => row.map(x => (x - bend) / (1 - bend))))
  const walls = normals.map((n): Mirror<3> => [-s, ...scale(Math.sqrt(1 - bend), n)])

  const space = spaceForm(3, curvature)
  const corners = wallNumbers.map(i => {
    if (corner(i) < 1e-12) return null
    const [a, b, c] = walls.filter((_, j) => j !== i) as [Mirror<3>, Mirror<3>, Mirror<3>]
    const p = orthogonal(a, b, c)
    // The two ends of the line through 0. The corner is on the inner side of its wall.
    const inside = dot(p, walls[i]!) < 0
    return space.normalize(inside ? p : (p.map(x => -x) as unknown as SpacePoint<3>))
  })

  return { ...reflectionGroup(space, walls), corners }
}

/** The matrix of -cos(π/m), with 1 on the diagonal. */
function wallProducts(orders: readonly number[]): number[][] {
  if (orders.length < 3 || orders.length > 6) throw new RangeError('Expected three to six orders')
  for (const m of orders) {
    if (!(Number.isInteger(m) && m >= 2)) {
      throw new RangeError(`Expected whole numbers from 2, received ${m}`)
    }
  }
  const products: number[][] = wallNumbers.map(i => wallNumbers.map(j => (i === j ? 1 : 0)))
  const pairs = [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 2],
    [1, 3],
    [0, 3],
  ] as const
  pairs.forEach(([i, j], k) => {
    const m = orders[k] ?? 2
    products[i]![j] = products[j]![i] = m === 2 ? 0 : -Math.cos(Math.PI / m)
  })
  return products
}

/** The signed determinant of a matrix of four rows without row i and column j. */
function cofactor(m: readonly (readonly number[])[], i: number, j: number): number {
  const [a, b, c] = m
    .filter((_, row) => row !== i)
    .map(row => row.filter((_, column) => column !== j)) as unknown as [Triple, Triple, Triple]
  return ((i + j) % 2 ? -1 : 1) * dot(a, cross(b, c))
}

/** Four vectors in space with these products. The first is along x and the second in
 * the plane of x and y. */
function vectorsWith(products: number[][]): Triple[] {
  const vectors: number[][] = products.map(() => [0, 0, 0])
  for (let j = 0; j < 3; j++) {
    for (let i = j; i < 4; i++) {
      const rest = products[i]![j]! - dot(vectors[i]!.slice(0, j), vectors[j]!.slice(0, j))
      vectors[i]![j] = i === j ? Math.sqrt(rest) : rest / vectors[j]![j]!
    }
  }
  return vectors as unknown as Triple[]
}

/** The list whose product with each of the three is 0. */
function orthogonal(a: Mirror<3>, b: Mirror<3>, c: Mirror<3>): SpacePoint<3> {
  return wallNumbers.map(j => cofactor([a, a, b, c], 0, j)) as unknown as SpacePoint<3>
}
