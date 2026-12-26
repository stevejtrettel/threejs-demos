import type { Triple } from '../math/domain.ts'

/** The point (1 − t)a + tb of the edge between vertices a and b. A vertex of the
 * mesh has a = b and t = 0. */
export interface EdgePoint {
  readonly a: number
  readonly b: number
  readonly t: number
}

/** Where the linear function with these values at the vertices crosses a level,
 * strictly between i and j.
 *
 * The crossing can be closer to one end than Float64 can resolve as a fraction
 * of the edge. Measured from that end, a is that end and t is small but correct,
 * although 1 − t may round to 1. Values decide which end is nearer, even in a
 * tie, so renumbering the mesh does not change the answer. */
function crossing(i: number, j: number, values: Float64Array, level: number): EdgePoint {
  const [u, v] = [values[i]!, values[j]!]
  const [toI, toJ] = [Math.abs(level - u), Math.abs(level - v)]
  const [a, b] = toI < toJ || (toI === toJ && u < v) ? [i, j] : [j, i]
  const near = values[a]!
  const far = values[b]!
  const span = far - near
  const t = Number.isFinite(span)
    ? (level - near) / span
    : (level / 2 - near / 2) / (far / 2 - near / 2)
  if (!(t > 0 && t < 1)) throw new RangeError('Crossing weight outside Float64 precision')
  return { a, b, t }
}

/** The points of a mesh cut at a level, numbered as they are first needed. Faces
 * that share an edge get the same point on it, so the cut has no cracks. */
export function cutPoints(values: Float64Array, level: number) {
  const points: EdgePoint[] = []
  const atVertex = new Map<number, number>()
  const onEdge = new Map<number, number>()

  function vertex(i: number) {
    let id = atVertex.get(i)
    if (id === undefined) {
      id = points.push({ a: i, b: i, t: 0 }) - 1
      atVertex.set(i, id)
    }
    return id
  }

  function between(i: number, j: number) {
    const edge = Math.min(i, j) * values.length + Math.max(i, j)
    let id = onEdge.get(edge)
    if (id === undefined) {
      id = points.push(crossing(i, j, values, level)) - 1
      onEdge.set(edge, id)
    }
    return id
  }

  return { points, vertex, between }
}

/** A function on the vertices, interpolated at a point of an edge. */
export function interpolate({ a, b, t }: EdgePoint, values: Float64Array) {
  return (1 - t) * values[a]! + t * values[b]!
}

/** The position of a point of an edge, for vertices x₀, y₀, z₀, x₁, y₁, z₁, … */
export function position({ a, b, t }: EdgePoint, x: Float64Array): Triple {
  const along = (k: number) => (1 - t) * x[3 * a + k]! + t * x[3 * b + k]!
  return [along(0), along(1), along(2)]
}
