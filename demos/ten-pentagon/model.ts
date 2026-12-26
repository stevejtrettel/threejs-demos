// Billiards in the regular right-angled pentagon, on the hyperboloid x² + y² - t² = -1.
// There a geodesic is p cosh s + v sinh s, a line is a unit normal n, and the reflection
// in that line is linear.
import { add, scale, type Triple } from 'kit/math'
import type { Pair } from 'kit/figure'

/** A place on a geodesic: a point and the unit tangent vector there. */
export interface Ray {
  at: Triple
  toward: Triple
}

/** A copy of the table. Wall k is the outward normal of the side from corner k to corner k + 1. */
export interface Tile {
  center: Triple
  corners: Triple[]
  walls: Triple[]
  /** Whether this copy is a mirror image of the table. */
  flipped: boolean
}

/** One straight piece of a path, up to the wall it meets, or null for the last piece. */
export interface Leg {
  ray: Ray
  length: number
  wall: number | null
}

export const minkowski = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] - a[2] * b[2]

export const distance = (p: Triple, q: Triple) => Math.acosh(Math.max(1, -minkowski(p, q)))

export const along = ({ at, toward }: Ray, s: number): Triple =>
  add(scale(Math.cosh(s), at), scale(Math.sinh(s), toward))

export const reflect = (p: Triple, wall: Triple): Triple =>
  add(p, scale(-2 * minkowski(p, wall), wall))

/** The unit direction at p of the geodesic to q. */
export function direction(p: Triple, q: Triple): Triple {
  const tangent = add(q, scale(minkowski(p, q), p))
  return scale(1 / Math.sqrt(minkowski(tangent, tangent)), tangent)
}

// The triangle from the center to a corner and the middle of a side has angles π/5, π/4, π/2.
const apothem = Math.acosh(Math.cos(Math.PI / 4) / Math.sin(Math.PI / 5))
const circumradius = Math.acosh(1 / Math.tan(Math.PI / 5))

const origin: Triple = [0, 0, 1]
const fifths = [0, 1, 2, 3, 4]
const fromOrigin = (angle: number, r: number): Triple => [
  Math.sinh(r) * Math.cos(angle),
  Math.sinh(r) * Math.sin(angle),
  Math.cosh(r),
]

/** The table, with a corner at the top. */
export const table: Tile = {
  center: origin,
  corners: fifths.map(k => fromOrigin(Math.PI * (1 / 2 + (2 * k) / 5), circumradius)),
  walls: fifths.map(k => {
    const angle = Math.PI * (1 / 2 + (2 * k + 1) / 5)
    return [
      Math.cosh(apothem) * Math.cos(angle),
      Math.cosh(apothem) * Math.sin(angle),
      Math.sinh(apothem),
    ]
  }),
  flipped: false,
}

export function reflectTile(tile: Tile, wall: Triple): Tile {
  const image = (p: Triple) => reflect(p, wall)
  return {
    center: image(tile.center),
    corners: tile.corners.map(image),
    walls: tile.walls.map(image),
    flipped: !tile.flipped,
  }
}

/** The copies of the table whose centers lie within a radius of the table's own center. */
export function tiling(radius: number): Tile[] {
  const name = (tile: Tile) => tile.center.map(x => Math.round(x * 1000)).join()
  const tiles = [table]
  const seen = new Set([name(table)])
  // The list grows while it is read, so neighbors of neighbors get their turn.
  for (const tile of tiles) {
    for (const wall of tile.walls) {
      const next = reflectTile(tile, wall)
      if (distance(origin, next.center) > radius || seen.has(name(next))) continue
      seen.add(name(next))
      tiles.push(next)
    }
  }
  return tiles
}

/**
 * The first wall of a tile that a ray from inside it meets.
 *
 * Only walls that the ray approaches count. So a wall just left is never met again, and a
 * path into a corner meets its two walls one after the other, at the same place.
 */
export function exit(ray: Ray, walls: Triple[]) {
  let first = { wall: 0, distance: Infinity }
  walls.forEach((normal, wall) => {
    const approach = minkowski(ray.toward, normal)
    if (approach <= 0) return
    const ratio = Math.max(0, -minkowski(ray.at, normal) / approach)
    const distance = ratio < 1 ? Math.atanh(ratio) : Infinity
    if (distance < first.distance) first = { wall, distance }
  })
  return first
}

/** The ray further on. Rescaling keeps rounding errors from building up over many bounces. */
function advance(ray: Ray, s: number): Ray {
  const at = along(ray, s)
  const p = scale(1 / Math.sqrt(-minkowski(at, at)), at)
  const v = add(scale(Math.sinh(s), ray.at), scale(Math.cosh(s), ray.toward))
  const tangent = add(v, scale(minkowski(v, p), p))
  return { at: p, toward: scale(1 / Math.sqrt(minkowski(tangent, tangent)), tangent) }
}

/** The path that stays in the table and bounces off its walls. */
export function bounce(start: Ray, length: number): Leg[] {
  const legs: Leg[] = []
  let ray = start
  let left = length
  for (;;) {
    const { wall, distance } = exit(ray, table.walls)
    if (distance >= left) return [...legs, { ray, length: left, wall: null }]
    legs.push({ ray, length: distance, wall })
    const hit = advance(ray, distance)
    ray = { at: hit.at, toward: reflect(hit.toward, table.walls[wall]!) }
    left -= distance
  }
}

/** The copies of the table that the path runs through when each bounce is unfolded. */
export function unfold(legs: Leg[]): Tile[] {
  const tiles = [table]
  let tile = table
  for (const { wall } of legs) {
    if (wall === null) break
    tile = reflectTile(tile, tile.walls[wall]!)
    tiles.push(tile)
  }
  return tiles
}

/** The outline of a tile, as points of the hyperboloid. */
export function outline({ corners }: Tile, perSide = 16): Triple[] {
  return corners.flatMap((corner, k) => {
    const next = corners[(k + 1) % corners.length]!
    const side = { at: corner, toward: direction(corner, next) }
    const length = distance(corner, next)
    return Array.from({ length: perSide }, (_, i) => along(side, (length * i) / perSide))
  })
}

/** The point itself if it is well inside the table, or else the last such point on the way to it. */
export function keepInside(p: Triple): Triple {
  const r = distance(origin, p)
  if (r < 1e-9) return origin
  const outward = { at: origin, toward: direction(origin, p) }
  return along(outward, Math.min(r, exit(outward, table.walls).distance - 0.03))
}

/** A flat picture of the hyperbolic plane. */
export interface Model {
  to(p: Triple): Pair
  /** Places off the edge of the plane are first brought just inside it. */
  from(at: Pair): Triple
}

export const disk: Model = {
  to: ([x, y, t]) => [x / (1 + t), y / (1 + t)],
  from([x, y]) {
    const shrink = Math.min(1, 0.999 / Math.hypot(x, y))
    const [a, b] = [x * shrink, y * shrink]
    const r2 = a * a + b * b
    return [(2 * a) / (1 - r2), (2 * b) / (1 - r2), (1 + r2) / (1 - r2)]
  },
}

/** The center of the disk is at i and its top is at infinity, so up is up in both pictures. */
export const halfPlane: Model = {
  to: ([x, y, t]) => [x / (t - y), 1 / (t - y)],
  from([a, b]) {
    const height = Math.max(b, 1e-3)
    const x = a / height
    const sum = height * (1 + x * x)
    return [x, (sum - 1 / height) / 2, (sum + 1 / height) / 2]
  },
}

/** The ray from a point that sets off at a Euclidean angle in the disk. */
export function rayInDisk(at: Triple, angle: number): Ray {
  const [x, y] = disk.to(at)
  const [a, b] = [Math.cos(angle), Math.sin(angle)]
  const outward = x * a + y * b
  return { at, toward: add([a, b, outward], scale(outward, at)) }
}

/** The Euclidean angle in the disk at which a ray sets off. */
export function angleInDisk({ at, toward }: Ray): number {
  const [x, y] = disk.to(at)
  return Math.atan2(toward[1] - y * toward[2], toward[0] - x * toward[2])
}
