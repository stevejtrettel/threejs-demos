import type { Triple } from '../math/domain.ts'
import type { Clipped, Samples } from './clip.ts'

/** A thin triangle can collapse or turn over when its corners are rounded, even
 * if its weights are good. So compare the normal of every new triangle, from the
 * positions as stored, with the normal of the face it lies in. */
export function requireOrientation(
  { x, faces }: Samples,
  { points, corners, parents }: Clipped,
  newX: Float64Array,
) {
  const isVertex = (i: number) => points[i]!.t === 0
  parents.forEach((parent, k) => {
    const i = corners[3 * k]!.id
    const j = corners[3 * k + 1]!.id
    const l = corners[3 * k + 2]!.id
    if (isVertex(i) && isVertex(j) && isVertex(l)) return // a whole face, not cut
    const [a, b, c] = normal(x, faces[3 * parent]!, faces[3 * parent + 1]!, faces[3 * parent + 2]!)
    const [u, v, w] = normal(newX, i, j, l)
    if (!(a * u + b * v + c * w > 0))
      throw new RangeError(
        'Cannot preserve cut triangle orientation in Float64 on source face ' + parent,
      )
  })
}

/** A normal of a triangle, of no particular length. Each side is scaled first, so
 * that the units of the coordinates cannot make the product overflow. */
function normal(x: Float64Array, i: number, j: number, k: number): Triple {
  const [a, b, c] = direction(x, i, j)
  const [d, e, f] = direction(x, i, k)
  return [b * f - c * e, c * d - a * f, a * e - b * d]
}

function direction(x: Float64Array, from: number, to: number): Triple {
  const a = x[3 * to]! - x[3 * from]!
  const b = x[3 * to + 1]! - x[3 * from + 1]!
  const c = x[3 * to + 2]! - x[3 * from + 2]!
  const size = Math.max(Math.abs(a), Math.abs(b), Math.abs(c))
  return size === 0 ? [0, 0, 0] : [a / size, b / size, c / size]
}
