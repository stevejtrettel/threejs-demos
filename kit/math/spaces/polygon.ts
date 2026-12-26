import type { Triple } from '../domain.ts'
import { cross } from '../points.ts'
import { root } from '../root.ts'
import { reflectionGroup, type ReflectionGroup } from './reflections.ts'
import { spaceForm, type Mirror, type Plane } from './space.ts'
import { cs, sn } from './trigonometry.ts'

/** A polygon whose mirror images tile the plane, with the group of its reflections.
 * Its center is the origin, at the same distance from every side. */
export interface ReflectionPolygon extends ReflectionGroup<2> {
  readonly space: Plane
  readonly orders: readonly number[]
  /** Corner k is where side k meets side k + 1. A corner at infinity is null. */
  readonly corners: readonly (Triple | null)[]
  /** Points around the edge, counterclockwise, at most `step` apart. Toward a corner
   * at infinity they stop at a distance of 12, which is far closer to it than a
   * pixel in any picture of the whole plane. */
  outline(step?: number): Triple[]
}

/** The polygon with angles π/m for each m in the list, in order around it. The
 * angles decide the plane: [2, 3, 5] is on the unit sphere, [2, 3, 6] in the flat
 * plane, and [2, 3, 7] in the hyperbolic plane. An order `Infinity` puts a corner at
 * infinity.
 *
 * With more than three sides the angles leave the shape free. This is the one with
 * an inscribed circle, which has the shortest perimeter. (Porti, Geometriae
 * Dedicata 156, 2012.) In the flat plane the circle has radius 1.
 */
export function reflectionPolygon(orders: readonly number[]): ReflectionPolygon {
  const count = orders.length
  if (count < 3) throw new RangeError('A polygon needs at least three angles')
  for (const m of orders) {
    if (!(m === Infinity || Number.isInteger(m)) || m < 2) {
      throw new RangeError(`Expected whole numbers from 2, or Infinity, received ${m}`)
    }
  }
  const curvature = curvatureOf(orders)
  const space = spaceForm(2, curvature)

  // The angle at the center between the feet of the two sides at a corner. The
  // angles add up to a full turn at one radius of the inscribed circle.
  const gap = (m: number, radius: number) =>
    2 * Math.asin(Math.min(1, Math.cos(Math.PI / m / 2) / cs(curvature, radius)))
  const excess = (radius: number) =>
    orders.reduce((sum, m) => sum + gap(m, radius), 0) - 2 * Math.PI
  const radius = curvature === 0 ? 1 : root(excess, radii(curvature, orders))

  const angles = [-Math.PI / 2] // the first side is at the bottom
  for (const m of orders.slice(0, -1)) angles.push(angles[angles.length - 1]! + gap(m, radius))
  const sides = angles.map((angle): Mirror<2> => {
    const c = cs(curvature, radius)
    return [-sn(curvature, radius), c * Math.cos(angle), c * Math.sin(angle)]
  })
  const corners = orders.map((m, k) =>
    m === Infinity ? null : space.normalize(cross(sides[k]!, sides[(k + 1) % count]!)),
  )

  function outline(step = 0.1): Triple[] {
    if (!(step > 0)) throw new RangeError('Expected a positive step')
    return angles.flatMap((angle, k) => {
      const foot = space.point([radius * Math.cos(angle), radius * Math.sin(angle)])
      const along: Triple = [0, -Math.sin(angle), Math.cos(angle)] // counterclockwise
      const reach = (corner: Triple | null) => (corner ? space.distance(foot, corner) : 12)
      const from = -reach(corners[(k + count - 1) % count]!)
      const to = reach(corners[k]!)
      const pieces = Math.ceil((to - from) / step)
      return Array.from({ length: pieces }, (_, i) =>
        space.exp(foot, along, from + (i * (to - from)) / pieces),
      )
    })
  }

  return { ...reflectionGroup(space, sides), space, orders, corners, outline }
}

/** The sign of the angle sum minus that of a flat polygon. */
function curvatureOf(orders: readonly number[]): number {
  const excess = orders.reduce((sum, m) => sum + 1 / m, 0) - (orders.length - 2)
  // Sums of reciprocals that are not equal to a whole number differ from it by more.
  return Math.abs(excess) < 1e-9 ? 0 : Math.sign(excess)
}

/** Two radii with the right one between them. */
function radii(curvature: number, orders: readonly number[]): [number, number] {
  // On a sphere the largest circle touches both sides of the sharpest corner.
  if (curvature > 0) return [0, Math.PI / Math.max(...orders) / 2]
  // The largest polygon has all its corners at infinity, so each gap is at most 2 asin(1 / cosh r).
  return [0, Math.acosh(1 / Math.sin(Math.PI / orders.length)) + 1]
}
