// Billiards in the regular right-angled pentagon of the hyperbolic plane.
import { scale, type Triple } from 'kit/math'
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

/** The first wall that a ray from inside the table meets. */
export function exit({ at, toward }: Ray) {
  const distances = walls.map(wall => space.crossing(wall, at, toward))
  const distance = Math.min(...distances)
  return { wall: distances.indexOf(distance), distance }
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
export function rayAt(picture: ConformalModel<2>, at: Triple, angle: number): Ray {
  const drawn = picture.tangent(at, [Math.cos(angle), Math.sin(angle)])
  return { at, toward: scale(picture.scale(at), drawn) }
}

/** The angle in a picture at which a ray sets off. */
export function angleIn(picture: ConformalModel<2>, { at, toward }: Ray) {
  const [x, y] = picture.vector(at, toward)
  return Math.atan2(y, x)
}
