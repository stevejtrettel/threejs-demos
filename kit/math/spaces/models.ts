import { EvaluationError, type Triple } from '../domain.ts'
import { lu } from '../linear/lu.ts'
import { matrix } from '../linear/matrix.ts'
import { add, dot, norm, scale, type Point } from '../points.ts'
import type { Dimension, Place, SpaceForm, SpacePoint } from './space.ts'

/** A picture of a space: where each point is drawn. */
export interface Model<D extends Dimension = Dimension, Q extends Point = Place<D>> {
  readonly space: SpaceForm<D>
  /** Where a point is drawn. A point the picture cannot show has no value. */
  to(p: SpacePoint<D>): Q
  /** The point drawn at a place. It throws if there is none. */
  from(place: Q): SpacePoint<D>
  /** The same, but a place off the picture gives a point just inside its edge. For dragging. */
  nearest(place: Q): SpacePoint<D>
  /** How a tangent vector at p is drawn. */
  vector(p: SpacePoint<D>, v: SpacePoint<D>): Q
  /** The tangent vector at p that is drawn as this arrow: the inverse of `vector`. In
   * `embedded` an arrow need not touch the surface, and only the part along it counts. */
  tangent(p: SpacePoint<D>, arrow: Q): SpacePoint<D>
}

/** A picture with the right angles. */
export interface ConformalModel<D extends Dimension = Dimension> extends Model<D> {
  /** How many times its true size a small thing at p is drawn. */
  scale(p: SpacePoint<D>): number
}

type Parts = (p: Point) => { above: Point; below: number }

/** The pictures here are all quotients of linear functions of the point, up to a
 * constant that `linear` leaves out. A tangent vector then follows from the quotient rule. */
function quotient<D extends Dimension>(
  X: SpaceForm<D>,
  name: string,
  parts: Parts,
  linear: Parts = parts,
) {
  function to(p: SpacePoint<D>): Place<D> {
    const { above, below } = parts(p)
    if (!(below > 0)) throw new EvaluationError('outside', name, ...p)
    return above.map(x => x / below) as unknown as Place<D>
  }
  function vector(p: SpacePoint<D>, v: SpacePoint<D>): Place<D> {
    const { below } = parts(p)
    const change = linear(v)
    return (to(p) as Point).map(
      (x, i) => (change.above[i]! - x * change.below) / below,
    ) as unknown as Place<D>
  }
  return { to, vector, tangent: tangentOf(X, vector) }
}

type Vector<D extends Dimension, Q> = (p: SpacePoint<D>, v: SpacePoint<D>) => Q

/** Solves for the tangent vector in a frame at p, by least squares. */
function tangentOf<D extends Dimension, Q extends Point>(X: SpaceForm<D>, vector: Vector<D, Q>) {
  return (p: SpacePoint<D>, arrow: Q): SpacePoint<D> => {
    const frame = X.frame(p)
    const drawn = frame.map(e => vector(p, e))
    const products = matrix(drawn.map(a => drawn.map(b => dot(a, b))))
    const parts = lu(products).solve(drawn.map(a => dot(a, arrow))).data
    const pieces = frame.map((e, i): Point => scale(parts[i]!, e as Point))
    return pieces.reduce((sum, piece) => add(sum, piece)) as unknown as SpacePoint<D>
  }
}

const point = <D extends Dimension>(first: number, rest: Point) =>
  [first, ...rest] as unknown as SpacePoint<D>
const place = <D extends Dimension>(x: Point) => x as unknown as Place<D>
const square = (x: Point) => x.reduce((sum, c) => sum + c * c, 0)

function outside(name: string, x: Point): never {
  throw new RangeError(`(${x.join(', ')}) is outside the picture ${name}`)
}

/** Brings a place inside a ball about 0. */
function within(radius: number, x: Point): Point {
  const r = norm(x)
  return r > radius ? scale(radius / r, x) : x
}

function hyperbolicOnly(name: string, X: SpaceForm): number {
  if (!(X.curvature < 0)) throw new RangeError(`${name} is a picture of hyperbolic spaces only`)
  return Math.sqrt(-X.curvature)
}

// How near the edge `nearest` goes. At curvature -1 this is 7.6 from the center.
const edge = 0.999

/** The picture with the right angles whose center has its true size, for every
 * curvature: a ball of radius 2/√-k if k < 0, the space itself if k = 0, and
 * stereographic projection if k > 0. */
export function conformal<D extends Dimension>(X: SpaceForm<D>): ConformalModel<D> {
  const k = X.curvature
  function from(x: Place<D>): SpacePoint<D> {
    const s = (k * square(x)) / 4
    if (!(1 + s > 0)) return outside('conformal', x)
    return point(
      (1 - s) / (1 + s),
      (x as Point).map(c => c / (1 + s)),
    )
  }
  return {
    space: X,
    ...quotient(
      X,
      'conformal',
      ([first, ...x]) => ({ above: scale(2, x), below: 1 + first! }),
      ([first, ...x]) => ({ above: scale(2, x), below: first! }),
    ),
    from,
    nearest: x => from(k < 0 ? place(within((2 * edge) / Math.sqrt(-k), x)) : x),
    scale: p => 2 / (1 + p[0]),
  }
}

/** Poincaré's picture of a hyperbolic space, in the unit disk or ball. */
export function poincare<D extends Dimension>(X: SpaceForm<D>): ConformalModel<D> {
  const r = hyperbolicOnly('poincare', X)
  const { to, from, vector, tangent, scale: size } = conformal(X)
  const smaller = (x: Place<D>) => place<D>(scale(r / 2, x as Point))
  const larger = (x: Point) => place<D>(scale(2 / r, x))
  return {
    space: X,
    to: p => smaller(to(p)),
    vector: (p, v) => smaller(vector(p, v)),
    tangent: (p, arrow) => tangent(p, larger(arrow)),
    from: x => from(larger(x)),
    nearest: x => from(larger(within(edge, x))),
    scale: p => (r / 2) * size(p),
  }
}

/** The picture in which every geodesic is straight: Klein's disk or ball, of radius
 * 1/√-k, if k < 0, the space itself if k = 0, and half of the sphere if k > 0. */
export function projective<D extends Dimension>(X: SpaceForm<D>): Model<D> {
  const k = X.curvature
  const from = (x: Place<D>) =>
    1 + k * square(x) > 0 ? X.normalize(point(1, x)) : outside('projective', x)
  const far = 1 - (1 - edge) ** 2 / 2 // where `nearest` stops in Poincaré's disk
  return {
    space: X,
    ...quotient(X, 'projective', ([first, ...x]) => ({ above: x, below: first! })),
    from,
    nearest: x => from(k < 0 ? place(within(far / Math.sqrt(-k), x)) : x),
  }
}

/** The upper half-plane or half-space, with the origin at height 1. The way up in
 * it is the way up at the center of Poincaré's disk, whose top is at infinity. */
export function halfSpace<D extends Dimension>(X: SpaceForm<D>): ConformalModel<D> {
  const r = hyperbolicOnly('halfSpace', X)
  function parts(p: Point) {
    const [first, ...x] = p
    const up = r * x.pop()!
    return { above: [...x.map(c => r * c), 1], below: first! - up }
  }
  function from(at: Place<D>): SpacePoint<D> {
    const x = [...(at as Point)]
    const height = x.pop()!
    if (!(height > 0)) return outside('halfSpace', at)
    const sum = height + square(x) / height
    return point((sum + 1 / height) / 2, [
      ...x.map(c => c / height / r),
      (sum - 1 / height) / 2 / r,
    ])
  }
  const pictured = quotient(X, 'halfSpace', parts, v => {
    const { above, below } = parts(v)
    return { above: [...above.slice(0, -1), 0], below }
  })
  return {
    space: X,
    ...pictured,
    from,
    nearest(at) {
      const x = [...(at as Point)]
      const height = Math.max(x.pop()!, 1 - edge)
      return from(place([...x, height]))
    },
    scale: p => r / parts(p).below,
  }
}

/** The plane as a surface in space: the sphere about 0, the plane z = 0, or the upper
 * sheet of the hyperboloid z² = x² + y² + 1/|k|. Only the first two have their true
 * lengths. */
export function embedded(X: SpaceForm<2>): Model<2, Triple> {
  const r = Math.sqrt(Math.abs(X.curvature))
  const from = ([x, y, z]: Triple) => X.normalize([r === 0 ? 1 : r * z, x, y])
  const swap = ([first, x, y]: Triple): Triple => [x, y, r === 0 ? 0 : first / r]
  const vector = (_: Triple, v: Triple) => swap(v)
  return { space: X, to: swap, vector, tangent: tangentOf(X, vector), from, nearest: from }
}
