import { add, dot, scale, type Point } from '../points.ts'
import type { Dimension, Mirror, SpaceForm, SpacePoint } from './space.ts'

/** A rigid motion or a mirror image of the space: the rows of a matrix that acts
 * on points, as in `SO3`. */
export type Motion<D extends Dimension> = readonly SpacePoint<D>[]

/** The isometries of a space, mirror images included. In a product the right
 * factor acts first. */
export interface Motions<D extends Dimension> {
  readonly identity: Motion<D>
  mul(g: Motion<D>, h: Motion<D>): Motion<D>
  inverse(g: Motion<D>): Motion<D>
  /** Where a point goes, or a tangent vector. */
  act(g: Motion<D>, p: SpacePoint<D>): SpacePoint<D>
  /** Where a mirror goes. */
  actOnMirror(g: Motion<D>, mirror: Mirror<D>): Mirror<D>
  reflection(mirror: Mirror<D>): Motion<D>
  /** The motion that slides p to q along the line through them. */
  translation(p: SpacePoint<D>, q: SpacePoint<D>): Motion<D>
  /** Removes the rounding errors from a product of many motions. */
  tidy(g: Motion<D>): Motion<D>
}

type Geometry<D extends Dimension> = Pick<
  SpaceForm<D>,
  | 'curvature'
  | 'origin'
  | 'direction'
  | 'distance'
  | 'mirror'
  | 'bisector'
  | 'reflect'
  | 'normalize'
  | 'inner'
>

export function motions<D extends Dimension>(dimension: D, X: Geometry<D>): Motions<D> {
  type P = SpacePoint<D>
  type M = Motion<D>
  const k = X.curvature
  const size = dimension + 1
  const indices = Array.from({ length: size }, (_, i) => i)
  const matrix = (entry: (i: number, j: number) => number) =>
    indices.map(i => indices.map(j => entry(i, j))) as unknown as M
  const transpose = (g: readonly Point[]) => matrix((i, j) => g[j]![i]!)

  const identity = matrix((i, j) => (i === j ? 1 : 0))
  const act = (g: M, p: P) => g.map(row => dot(row, p)) as unknown as P
  // The columns of a product are the images of the columns of its right factor.
  const mul = (g: M, h: M) => transpose(transpose(h).map(column => act(g, column)))

  /** A motion preserves p₀² + k|x|², so its inverse is its transpose up to factors k. */
  function inverse(g: M): M {
    const corner = g[0]![0]
    return matrix((i, j) => {
      if (i === 0) return j === 0 ? corner : k * g[j]![0]
      if (j > 0) return g[j]![i]!
      // Both are the same number. The first also holds for k = 0, and the second
      // where the corner vanishes on a sphere.
      if (Math.abs(corner) < 1 / 2) return g[0]![i]! / k
      let sum = 0
      for (let row = 1; row < size; row++) sum += g[row]![i]! * g[row]![0]
      return -sum / corner
    })
  }

  function reflection(mirror: Mirror<D>): M {
    return transpose(identity.map(axis => X.reflect(mirror, axis)))
  }

  function translation(p: P, q: P): M {
    if (X.distance(p, q) === 0) return identity
    // Two mirrors perpendicular to the line: one at p, and one halfway to q.
    const start = X.mirror(p, X.direction(p, q))
    return mul(reflection(X.bisector(p, q)), reflection(start))
  }

  function tidy(g: M): M {
    const [first, ...rest] = transpose(g)
    const p = X.normalize(first!)
    const columns: P[] = []
    for (const column of rest) {
      const along = column[0] * p[0] + k * (dot(column, p) - column[0] * p[0])
      let v = add(column as Point, scale(-along, p as Point)) as unknown as P
      for (const e of columns) {
        v = add(v as Point, scale(-X.inner(v, e), e as Point)) as unknown as P
      }
      columns.push(scale(1 / Math.sqrt(X.inner(v, v)), v as Point) as unknown as P)
    }
    return transpose([p, ...columns])
  }

  return {
    identity,
    mul,
    inverse,
    act,
    actOnMirror: (g, c) => transpose(inverse(g)).map(row => dot(row, c)) as unknown as Mirror<D>,
    reflection,
    translation,
    tidy,
  }
}
