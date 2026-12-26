import type { Triple } from './domain.ts'

/** A point or a vector, in any number of dimensions. */
export type Point = readonly number[]

/** What a function may be given for a point: a list, a typed array, or an
 * object with coordinates such as a Three.js vector. Functions return lists. */
export type PointLike =
  ArrayLike<number> | { readonly x: number; readonly y: number; readonly z?: number }

/** The same number of coordinates as P, without the particular numbers:
 * [0, 1, 0] is a list of three numbers. */
export type Coordinates<P extends Point> = { readonly [K in keyof P]: number }

/** A new list with the coordinates of p. */
export function coordinates(p: PointLike): number[] {
  if (!('length' in p)) return p.z === undefined ? [p.x, p.y] : [p.x, p.y, p.z]
  if (p.length === 3) return [p[0]!, p[1]!, p[2]!] // see triple()
  return Array.from(p)
}

// Rays, rotations and samples of surfaces do this arithmetic millions of times,
// and a triple written out is several times faster than a general copy.
function triple<P extends Point>(x: number, y: number, z: number): Coordinates<P> {
  return [x, y, z] as unknown as Coordinates<P>
}

function sameDimension(p: Point, q: Point) {
  if (p.length !== q.length) {
    throw new RangeError(`Cannot combine ${p.length} coordinates with ${q.length}`)
  }
}

export function add<const P extends Point>(p: P, q: Coordinates<P>): Coordinates<P> {
  sameDimension(p, q)
  if (p.length === 3) return triple(p[0]! + q[0]!, p[1]! + q[1]!, p[2]! + q[2]!)
  return p.map((x, i) => x + q[i]!) as unknown as Coordinates<P>
}

export function sub<const P extends Point>(p: P, q: Coordinates<P>): Coordinates<P> {
  sameDimension(p, q)
  if (p.length === 3) return triple(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)
  return p.map((x, i) => x - q[i]!) as unknown as Coordinates<P>
}

export function scale<const P extends Point>(s: number, p: P): Coordinates<P> {
  if (p.length === 3) return triple(s * p[0]!, s * p[1]!, s * p[2]!)
  return p.map(x => s * x) as unknown as Coordinates<P>
}

export function dot(p: Point, q: Point): number {
  sameDimension(p, q)
  let sum = 0
  for (let i = 0; i < p.length; i++) sum += p[i]! * q[i]!
  return sum
}

export function cross(p: Triple, q: Triple): Triple {
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
}

export function norm(p: Point): number {
  return Math.hypot(...p)
}

export function distance(p: Point, q: Point): number {
  return norm(sub(p, q))
}

/** The unit vector along p. The zero vector has none. */
export function normalize<const P extends Point>(p: P): Coordinates<P> {
  const length = norm(p)
  if (!(length > 0 && Number.isFinite(length))) {
    throw new RangeError(`No direction for (${p.join(', ')})`)
  }
  return p.map(x => x / length) as unknown as Coordinates<P>
}
