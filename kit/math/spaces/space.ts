import { asInterval, type Pair, type Triple } from '../domain.ts'
import type { Curve } from '../maps.ts'
import { add, cross, scale, sub, type Point } from '../points.ts'
import { motions, type Motion, type Motions } from './motions.ts'
import { arcsn, cs, sn } from './trigonometry.ts'

// A point is (p₀, x) with p₀² + k|x|² = 1: a sphere for k > 0, the plane p₀ = 1 for
// k = 0, and one sheet of a hyperboloid for k < 0. The length of a tangent vector
// (v₀, v) is |v|² + v₀²/k, where v₀ = 0 if k = 0. One formula then serves every k,
// and nothing jumps as k passes through 0.

export type Dimension = 2 | 3

/** A point of the space, or a tangent vector: one more number than the dimension. */
export type SpacePoint<D extends Dimension> = {
  2: Triple
  3: readonly [number, number, number, number]
}[D]

/** A point of a picture with as many dimensions as the space. */
export type Place<D extends Dimension> = { 2: Pair; 3: Triple }[D]

/** A line in the plane, or a plane in space, that reflects. It is the list c for
 * which c·p = 0 at its own points p, with c·p > 0 on one side and c·p < 0 on the other. */
export type Mirror<D extends Dimension> = SpacePoint<D>

/** A sphere, a flat space or a hyperbolic space. */
export interface SpaceForm<D extends Dimension = Dimension> extends Motions<D> {
  readonly dimension: D
  readonly curvature: number
  /** The point [1, 0, …]. */
  readonly origin: SpacePoint<D>

  /** The point reached from the origin along a vector: at distance |x| in the direction x. */
  point(x: Place<D>): SpacePoint<D>
  distance(p: SpacePoint<D>, q: SpacePoint<D>): number
  /** The inner product of two tangent vectors at the same point. */
  inner(v: SpacePoint<D>, w: SpacePoint<D>): number
  /** Perpendicular unit tangent vectors at p, one for each dimension. */
  frame(p: SpacePoint<D>): SpacePoint<D>[]

  /** The point reached from p at time t with velocity v. */
  exp(p: SpacePoint<D>, v: SpacePoint<D>, t?: number): SpacePoint<D>
  /** The velocity that goes from p to q along the shortest way in time 1. */
  log(p: SpacePoint<D>, q: SpacePoint<D>): SpacePoint<D>
  /** The unit tangent vector at p toward q. */
  direction(p: SpacePoint<D>, q: SpacePoint<D>): SpacePoint<D>
  /** The geodesic from p with velocity v, for times from 0 to `to`. */
  geodesic(p: SpacePoint<D>, v: SpacePoint<D>, to: number): Curve<SpacePoint<D>>
  /** The shortest way from p to q, at unit speed. */
  segment(p: SpacePoint<D>, q: SpacePoint<D>): Curve<SpacePoint<D>>

  /** The mirror through p perpendicular to a tangent vector, which points to its positive side. */
  mirror(p: SpacePoint<D>, normal: SpacePoint<D>): Mirror<D>
  /** The mirror that exchanges p and q, with q on its positive side. */
  bisector(p: SpacePoint<D>, q: SpacePoint<D>): Mirror<D>
  /** The distance to a mirror, negative on its negative side. */
  distanceTo(mirror: Mirror<D>, p: SpacePoint<D>): number
  /** The time at which the geodesic from p with velocity v next passes to the positive
   * side of a mirror. It is Infinity if that never happens, and 0 if the geodesic is
   * already past the mirror and moving on. One that has just bounced off is moving back,
   * so it does not meet the same mirror again at once. */
  crossing(mirror: Mirror<D>, p: SpacePoint<D>, v: SpacePoint<D>): number
  /** The mirror image of a point or of a tangent vector. */
  reflect(mirror: Mirror<D>, p: SpacePoint<D>): SpacePoint<D>

  /** The nearest point of the space to a list that has drifted off it. */
  normalize(p: SpacePoint<D>): SpacePoint<D>
}

export interface Plane extends SpaceForm<2> {
  /** The circle about a point, counterclockwise from 0 to 2π. */
  circle(center: Triple, radius: number): Curve<Triple>
  /** The mirror along the line from p to q, with its positive side on the left. */
  line(p: Triple, q: Triple): Mirror<2>
  /** The turn about a point by an angle, counterclockwise. */
  rotation(center: Triple, angle: number): Motion<2>
}

type FormOf<D extends Dimension> = { 2: Plane; 3: SpaceForm<3> }[D]

/** The space of this dimension with constant curvature: `spaceForm(2, -1)` is the
 * hyperbolic plane. Any curvature will do, and pictures change smoothly with it. */
export function spaceForm<D extends Dimension>(dimension: D, curvature: number): FormOf<D> {
  if (!Number.isFinite(curvature)) throw new RangeError('Expected a finite curvature')
  if (dimension === 2) return plane(curvature) as FormOf<D>
  if (dimension === 3) return form(3, curvature) as FormOf<D>
  throw new RangeError(`Expected dimension 2 or 3, received ${dimension}`)
}

/** Curvature -1. */
export const hyperbolic = <D extends Dimension>(dimension: D) => spaceForm(dimension, -1)
/** Curvature 0. */
export const euclidean = <D extends Dimension>(dimension: D) => spaceForm(dimension, 0)
/** Curvature 1. */
export const spherical = <D extends Dimension>(dimension: D) => spaceForm(dimension, 1)

/** The product of all coordinates after the first. */
function flat(v: Point, w: Point): number {
  let sum = 0
  for (let i = 1; i < v.length; i++) sum += v[i]! * w[i]!
  return sum
}

function form<D extends Dimension>(dimension: D, k: number): SpaceForm<D> {
  type P = SpacePoint<D>
  const plus = (p: P, q: P) => add(p as Point, q as Point) as unknown as P
  const minus = (p: P, q: P) => sub(p as Point, q as Point) as unknown as P
  const times = (s: number, p: P) => scale(s, p as Point) as unknown as P
  const point = (first: number, rest: Point) => [first, ...rest] as unknown as P

  const origin = point(1, Array(dimension).fill(0))

  const inner = (v: P, w: P) => flat(v, w) + (k === 0 ? 0 : (v[0] * w[0]) / k)
  const length = (v: P) => Math.sqrt(Math.max(0, inner(v, v)))

  function normalize(p: P): P {
    const square = p[0] ** 2 + k * flat(p, p)
    if (!(square > 0)) throw new RangeError(`No point of the space is near (${p.join(', ')})`)
    const size = Math.sqrt(square)
    return times(k <= 0 && p[0] < 0 ? -1 / size : 1 / size, p)
  }

  // The straight line between p and q in the list of coordinates has length
  // 2 sn(d/2), and the sum p + q has size 2 cs(d/2).
  function distance(p: P, q: P): number {
    const r = Math.sqrt(Math.abs(k))
    if (k < 0) {
      // Between points far apart that line is a difference of large numbers.
      const product = p[0] * q[0] + k * flat(p, q)
      if (product > 2) return Math.acosh(product) / r
    }
    const half = length(minus(p, q)) / 2
    if (k <= 0) return 2 * arcsn(k, half)
    const sum = plus(p, q)
    return (2 * Math.atan2(r * half, Math.sqrt(sum[0] ** 2 + k * flat(sum, sum)) / 2)) / r
  }

  function exp(p: P, v: P, t = 1): P {
    const speed = length(v)
    if (speed === 0 || t === 0) return p
    const q = plus(times(cs(k, speed * t), p), times(sn(k, speed * t) / speed, v))
    if (k > 0) return normalize(q)
    // Far out on a hyperboloid p₀² + k|x|² is lost to rounding. Solve for p₀ instead.
    const [, ...x] = q as Point
    return point(Math.sqrt(1 - k * flat(q, q)), x)
  }

  function direction(p: P, q: P): P {
    // q - cs(d) p, written so that nearby points do not cancel.
    const chord = minus(q, p)
    const toward = plus(chord, times((k * inner(chord, chord)) / 2, p))
    const size = length(toward)
    if (!(size > 1e-14))
      throw new RangeError('No single direction leads from this point to that one')
    return times(1 / size, toward)
  }

  function log(p: P, q: P): P {
    const d = distance(p, q)
    return d < 1e-12 ? minus(q, p) : times(d, direction(p, q))
  }

  function geodesic(p: P, v: P, to: number): Curve<P> {
    return {
      domain: to < 0 ? asInterval([to, 0]) : asInterval([0, to]),
      evaluate: t => exp(p, v, t),
    }
  }

  function unitMirror(c: P): Mirror<D> {
    const square = k * c[0] ** 2 + flat(c, c)
    if (!(square > 0)) throw new RangeError(`(${c.join(', ')}) is not a mirror`)
    return times(1 / Math.sqrt(square), c)
  }

  // In the next two functions the first number of the mirror has two forms. One
  // holds for k = 0 and keeps its digits near there. The other is for the points of a
  // sphere where p₀, or p₀ + q₀, vanishes.
  function mirror(p: P, normal: P): Mirror<D> {
    const [, ...n] = normal as Point
    return unitMirror(point(p[0] > 1 / 2 ? -flat(normal, p) / p[0] : normal[0] / k, n))
  }

  function bisector(p: P, q: P): Mirror<D> {
    const chord = minus(q, p)
    const [, ...n] = chord as Point
    const sum = p[0] + q[0]
    return unitMirror(point(sum > 1 / 2 ? (flat(p, p) - flat(q, q)) / sum : chord[0] / k, n))
  }

  function pairing(c: Mirror<D>, p: P) {
    return c[0] * p[0] + flat(c, p)
  }

  function crossing(c: Mirror<D>, p: P, v: P): number {
    const speed = length(v)
    if (speed === 0) return Infinity
    // On the way the product with the mirror is a cs(s) + b sn(s), at distance s.
    const a = pairing(c, p)
    const b = pairing(c, v) / speed
    const r = Math.sqrt(Math.abs(k))
    if (k > 0) {
      const angle = Math.atan2(-r * a, b)
      if (angle >= 0) return angle / r / speed
      return b > 0 ? 0 : (angle + 2 * Math.PI) / r / speed
    }
    if (b <= 0) return Infinity
    const ratio = Math.max(0, -a / b)
    if (k === 0) return ratio / speed
    return r * ratio < 1 ? Math.atanh(r * ratio) / r / speed : Infinity
  }

  function reflect(c: Mirror<D>, p: P): P {
    const [first, ...rest] = c as Point
    return minus(p, times(2 * pairing(c, p), point(k * first!, rest)))
  }

  function frame(p: P): P[] {
    // The axes at the origin, carried along the shortest way to p.
    const axes = Array.from({ length: dimension }, (_, i) =>
      point(
        0,
        Array.from({ length: dimension }, (_, j) => (i === j ? 1 : 0)),
      ),
    )
    const g = group.translation(origin, p)
    return axes.map(axis => group.act(g, axis))
  }

  const group = motions<D>(dimension, { curvature: k, reflect, normalize, inner })

  return {
    dimension,
    curvature: k,
    origin,
    point: x => exp(origin, point(0, x)),
    distance,
    inner,
    frame,
    exp,
    log,
    direction,
    geodesic,
    segment: (p, q) => geodesic(p, direction(p, q), distance(p, q)),
    mirror,
    bisector,
    distanceTo: (c, p) => arcsn(k, pairing(c, p)),
    crossing,
    reflect,
    normalize,
    ...group,
  }
}

function plane(k: number): Plane {
  const X = form(2, k)

  function circle(center: Triple, radius: number): Curve<Triple> {
    const [e1, e2] = X.frame(center) as [Triple, Triple]
    return {
      domain: asInterval([0, 2 * Math.PI]),
      evaluate: t => X.exp(center, add(scale(Math.cos(t), e1), scale(Math.sin(t), e2)), radius),
    }
  }

  function line(p: Triple, q: Triple): Mirror<2> {
    const [a, b, c] = cross(p, q)
    const size = Math.sqrt(k * a * a + b * b + c * c)
    if (!(size > 0)) throw new RangeError('Two different points are needed for a line')
    return [a / size, b / size, c / size]
  }

  function rotation(center: Triple, angle: number): Motion<2> {
    const [e1, e2] = X.frame(center) as [Triple, Triple]
    // Two reflections turn by twice the angle between the mirrors.
    const half = angle / 2
    const first = X.mirror(center, e2)
    const second = X.mirror(center, add(scale(-Math.sin(half), e1), scale(Math.cos(half), e2)))
    return X.mul(X.reflection(second), X.reflection(first))
  }

  return { ...X, circle, line, rotation }
}
