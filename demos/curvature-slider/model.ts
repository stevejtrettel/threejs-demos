// A triangle of three rods, hinged at the corners, in the plane of curvature K. When K changes the
// rods keep their lengths, so only the angles can give way.
import { normalize, type Pair, type Triple } from 'kit/math'
import { spaceForm, type Plane } from 'kit/math/spaces'

export const MOST = 1.2
export const plane = (K: number): Plane => spaceForm(2, K)

/** Where the corners were put, and in which plane. Each is given by the vector that leads to it
 * from the origin. */
export interface Triangle {
  readonly curvature: number
  readonly corners: readonly [Pair, Pair, Pair]
}
export type Corners = readonly [Triple, Triple, Triple]

const SIDE = 1.5
export const equilateral: Triangle = {
  curvature: 0,
  corners: [90, 210, 330].map((degrees): Pair => {
    const angle = (degrees * Math.PI) / 180
    return [(SIDE / Math.sqrt(3)) * Math.cos(angle), (SIDE / Math.sqrt(3)) * Math.sin(angle)]
  }) as unknown as Triangle['corners'],
}

/** The vector that leads from the origin to a point. */
export function vectorTo(X: Plane, p: Triple): Pair {
  const [, x, y] = X.log(X.origin, p)
  return [x, y]
}

/** sn(s) is sin(rs)/r, s or sinh(rs)/r with r = √|K|. */
const sn = (X: Plane, s: number) => X.point([s, 0])[1]

/** The angle between sides b and c of the triangle with sides a, b and c. */
function angleFrom(X: Plane, a: number, b: number, c: number) {
  const half = (a + b + c) / 2
  if (X.curvature > 0 && half * Math.sqrt(X.curvature) >= Math.PI)
    throw new RangeError('on so small a sphere the three sides would go more than once around')
  const parts = (...lengths: number[]) =>
    Math.sqrt(
      Math.max(
        0,
        lengths.reduce((product, s) => product * sn(X, s), 1),
      ),
    )
  return 2 * Math.atan2(parts(half - b, half - c), parts(half, half - a))
}

/** The triangle in another plane, with the same sides. Its middle stays in place, and the first
 * corner stays in the same direction from there. */
export function carried({ curvature, corners }: Triangle, X: Plane): Corners {
  const old = plane(curvature)
  const [p, q, r] = corners.map(old.point) as unknown as Corners
  if (curvature === X.curvature) return [p, q, r]
  const [a, b, c] = [old.distance(q, r), old.distance(r, p), old.distance(p, q)]
  const angle = angleFrom(X, a, b, c) * turning([p, q, r])
  const fresh: Corners = [
    X.origin,
    X.point([c, 0]),
    X.point([b * Math.cos(angle), b * Math.sin(angle)]),
  ]
  const before = placement(old, [p, q, r])
  const after = placement(X, fresh)
  const turn = X.rotation(X.origin, before.direction - after.direction)
  const back = X.translation(X.origin, X.point(vectorTo(old, before.middle)))
  const motion = X.mul(back, X.mul(turn, after.toOrigin))
  return fresh.map(corner => X.act(motion, corner)) as unknown as Corners
}

function placement(X: Plane, corners: Corners) {
  const sum = [0, 1, 2].map(i => corners[0][i]! + corners[1][i]! + corners[2][i]!)
  const middle = X.normalize(sum as unknown as Triple)
  const toOrigin = X.translation(middle, X.origin)
  const [x, y] = vectorTo(X, X.act(toOrigin, corners[0]))
  return { middle, toOrigin, direction: Math.atan2(y, x) }
}

/** 1 if the corners go around counterclockwise, and −1 if not. */
export function turning([p, q, r]: Corners): 1 | -1 {
  const volume =
    p[0] * (q[1] * r[2] - q[2] * r[1]) -
    q[0] * (p[1] * r[2] - p[2] * r[1]) +
    r[0] * (p[1] * q[2] - p[2] * q[1])
  return volume < 0 ? -1 : 1
}

export function angles(X: Plane, corners: Corners): Triple {
  return corners.map((p, i) => {
    const [v, w] = [1, 2].map(k => X.direction(p, corners[(i + k) % 3]!)) as [Triple, Triple]
    return Math.acos(Math.max(-1, Math.min(1, X.inner(v, w))))
  }) as unknown as Triple
}

/** The three sides, each as points at equal distances. */
export const sides = (X: Plane, corners: Corners, pieces = 64): Triple[][] =>
  corners.map((p, i) => {
    const side = X.segment(p, corners[(i + 1) % 3]!)
    return Array.from({ length: pieces + 1 }, (_, k) => side.evaluate((k * side.domain.b) / pieces))
  })

/** The area, added up around the edge without using the angles. The sector between the origin and a
 * small piece of the edge has area (1 − cs(r))/K dθ, which is 2 sn²(r/2) dθ. */
export function area(X: Plane, corners: Corners, pieces = 400) {
  const edge = sides(X, corners, pieces).flatMap(side => side.slice(0, -1).map(p => vectorTo(X, p)))
  let sum = 0
  edge.forEach(([x, y], i) => {
    const [u, v] = edge[(i + 1) % edge.length]!
    const turn = Math.atan2(x * v - y * u, x * u + y * v)
    const sector = ([x, y]: Pair) => 2 * sn(X, Math.hypot(x, y) / 2) ** 2
    sum += ((sector([x, y]) + sector([u, v])) / 2) * turn
  })
  return Math.abs(sum)
}

export const FOOT = 2.1

/** How far out the surface is drawn. The open ones all cover the same disk. The sphere closes when
 * it is small enough. */
export function reachOf(K: number) {
  const r = Math.sqrt(Math.abs(K))
  if (K < 0) return Math.asinh(FOOT * r) / r
  if (K === 0) return FOOT
  if (FOOT * r <= 1) return Math.asin(FOOT * r) / r
  const closing = (FOOT - 1 / r) / (FOOT - 1 / Math.sqrt(MOST))
  return ((Math.PI / 2) * (1 + Math.min(1, closing))) / r
}

/**
 * The plane as a surface in space, touching a flat plane at the origin: a sphere below it or a bowl
 * above it. The bowl has its true lengths only if they are measured as in relativity.
 */
export function standing(X: Plane) {
  const r = Math.sqrt(Math.abs(X.curvature))
  const height = (first: number) => (r === 0 ? 0 : (first - 1) / r)
  const reach = reachOf(X.curvature)
  /** Keeps the whole of it in the middle of the picture. */
  const shift = -height(X.point([reach, 0])[0]) / 2
  return {
    reach,
    shift,
    to: ([first, x, y]: Triple): Triple => [x, y, height(first) + shift],
    partials(s: number, angle: number) {
      const [cs, sn] = X.point([s, 0])
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      return {
        u: [cs * cos, cs * sin, -Math.sign(X.curvature) * r * sn] as Triple,
        v: [-sn * sin, sn * cos, 0] as Triple,
      }
    },
    /** A little way off the surface, on the side of the reader. */
    outward: (p: Triple): Triple =>
      normalize([X.curvature * p[1], X.curvature * p[2], r === 0 ? 1 : r * p[0]]),
  }
}

/** A swing from one end of the slider to the other. */
export const curvatureAt = (phase: number) => {
  const K = MOST * Math.sin(phase)
  return Math.abs(K) < 1e-9 ? 0 : K
}
export const phaseOf = (K: number) => Math.asin(Math.max(-1, Math.min(1, K / MOST)))
