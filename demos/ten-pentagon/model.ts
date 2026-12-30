// Billiards in the regular right-angled pentagon of the hyperbolic plane.
import { add, dot, scale, type Triple } from 'kit/math'
import { reflectionPolygon, type ConformalModel, type Motion } from 'kit/math/spaces'

/** The table, with a corner at the top. */
export const table = reflectionPolygon([2, 2, 2, 2, 2])
export const { space } = table
const walls = table.mirrors
const { origin } = space

/** A place on a geodesic: a point and the unit tangent vector there. */
export interface Ray {
  at: Triple
  toward: Triple
}

/** One straight piece of a path, up to the wall it meets, or null for the last piece. */
export interface Leg {
  ray: Ray
  length: number
  wall: number | null
}

export const along = ({ at, toward }: Ray, s: number) => space.exp(at, toward, s)

/**
 * The first wall that a ray from inside the table meets.
 *
 * Only walls that the ray approaches count. So a wall just left is never met again, and a
 * path into a corner meets its two walls one after the other, at the same place.
 */
export function exit({ at, toward }: Ray) {
  let first = { wall: 0, distance: Infinity }
  walls.forEach((mirror, wall) => {
    // The product with the mirror is 0 where cosh(s) at + sinh(s) toward meets it.
    const approach = dot(mirror, toward)
    if (approach <= 0) return
    const ratio = Math.max(0, -dot(mirror, at) / approach)
    const distance = ratio < 1 ? Math.atanh(ratio) : Infinity
    if (distance < first.distance) first = { wall, distance }
  })
  return first
}

/** The path that stays in the table and bounces off its walls. */
export function bounce(start: Ray, length: number): Leg[] {
  const legs: Leg[] = []
  let ray = start
  let left = length
  for (;;) {
    const { wall, distance } = exit(ray)
    if (distance >= left) return [...legs, { ray, length: left, wall: null }]
    legs.push({ ray, length: distance, wall })
    const at = along(ray, distance)
    const arriving = space.act(space.translation(ray.at, at), ray.toward)
    ray = { at, toward: space.reflect(walls[wall]!, arriving) }
    left -= distance
  }
}

/** The copies of the table that the path runs through when each bounce is unfolded. */
export function unfold(legs: Leg[]): Motion<2>[] {
  const tiles = [space.identity]
  for (const { wall } of legs) {
    if (wall === null) break
    tiles.push(space.mul(tiles[tiles.length - 1]!, space.reflection(walls[wall]!)))
  }
  return tiles
}

/** The point itself if it is well inside the table, or else the last such point on the way to it. */
export function keepInside(p: Triple): Triple {
  const r = space.distance(origin, p)
  if (r < 1e-9) return origin
  const outward = { at: origin, toward: space.direction(origin, p) }
  return along(outward, Math.min(r, exit(outward).distance - 0.03))
}

/** The ray from a point that sets off at an angle in a picture. */
export function rayAt({ vector }: ConformalModel<2>, at: Triple, angle: number): Ray {
  const [e1, e2] = space.frame(at) as [Triple, Triple]
  // The picture turns the frame, but keeps its angles.
  const turned = angle - angleOf(vector(at, e1))
  return { at, toward: add(scale(Math.cos(turned), e1), scale(Math.sin(turned), e2)) }
}

/** The angle in a picture at which a ray sets off. */
export const angleIn = ({ vector }: ConformalModel<2>, { at, toward }: Ray) =>
  angleOf(vector(at, toward))

const angleOf = ([x, y]: readonly [number, number]) => Math.atan2(y, x)
