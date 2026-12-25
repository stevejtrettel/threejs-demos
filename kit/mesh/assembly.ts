import type { Apply, Vector } from 'kit/math/discrete'
import type { Halfedges } from './halfedges.ts'
import { cross, inner, measure } from './triangle.ts'

/** Twice the area over the longest side squared, for a triangle too thin to use. */
const thinnest = 1e-13
/** The solvers divide by squared areas, which lose their digits below this. */
const smallest = 1e-290

/** Linear finite elements on a triangle surface in R³. Each vertex gets a
 * third of the area of every triangle around it. Nothing is added on the
 * boundary, which is the Neumann condition. */
export function assemble(H: Halfedges, x: Vector, faces: Uint32Array) {
  const mass = new Float64Array(H.vertices)
  const weights = new Float64Array(H.edges)
  for (let f = 0; f < H.triangles; f++) {
    const { corners, normal, twiceArea, sides, dots } = measure(x, faces, f)
    if (!normal.every(Number.isFinite) || twiceArea ** 2 === Infinity) throw new RangeError('Triangle ' + f + ' is too large')
    const longest = Math.max(...sides.map(side => inner(side, side)))
    if (!(twiceArea > thinnest * longest)) throw new RangeError('Degenerate triangle ' + f)
    if (twiceArea ** 2 < smallest) throw new RangeError('Triangle ' + f + ' is too small')
    const first = H.first[f]!
    const across = [H.next[first]!, H.previous[first]!, first]
    for (let k = 0; k < 3; k++) {
      mass[corners[k]!]! += twiceArea / 6
      // Half the cotangent of the angle across from the edge.
      weights[across[k]! >> 1]! += dots[k]! / (2 * twiceArea)
    }
  }

  const diagonal = new Float64Array(H.vertices)
  for (let e = 0; e < H.edges; e++) {
    diagonal[H.tail[2 * e]!]! += weights[e]!
    diagonal[H.tail[2 * e + 1]!]! += weights[e]!
  }
  const area = mass.reduce((sum, m) => sum + m, 0)
  if (!(Number.isFinite(area) && mass.every(m => m > 0) && diagonal.every(d => d > 0 && Number.isFinite(d))))
    throw new RangeError('Invalid surface metric')

  /** Ku, where the pairing of Ku with v is the integral of ∇u · ∇v. */
  const stiffness: Apply = (u, out) => {
    out.fill(0)
    for (let e = 0; e < weights.length; e++) {
      const i = H.tail[2 * e]!
      const j = H.tail[2 * e + 1]!
      const flow = weights[e]! * (u[i]! - u[j]!)
      out[i]! += flow
      out[j]! -= flow
    }
  }

  /** The gradients of the three barycentric coordinates on triangle f. */
  function hatGradients(f: number) {
    const { corners, normal, twiceArea, sides } = measure(x, faces, f)
    const gradients = sides.map(side => cross(normal, side).map(v => v / twiceArea ** 2))
    return { corners, gradients, area: twiceArea / 2 }
  }

  /** One vector in R³ per triangle, from one number per vertex. */
  function gradient(u: Vector) {
    const X = new Float64Array(3 * H.triangles)
    for (let f = 0; f < H.triangles; f++) {
      const { corners, gradients } = hatGradients(f)
      for (let k = 0; k < 3; k++) {
        for (let axis = 0; axis < 3; axis++) X[3 * f + axis]! += u[corners[k]!]! * gradients[k]![axis]!
      }
    }
    return X
  }

  /** The adjoint of the gradient, with triangles weighted by area. */
  function adjoint(X: Vector) {
    const out = new Float64Array(H.vertices)
    for (let f = 0; f < H.triangles; f++) {
      const { corners, gradients, area } = hatGradients(f)
      for (let k = 0; k < 3; k++) {
        for (let axis = 0; axis < 3; axis++) out[corners[k]!]! += area * X[3 * f + axis]! * gradients[k]![axis]!
      }
    }
    return out
  }

  return { connectivity: H, x, faces, area, mass, weights, diagonal, stiffness, gradient, adjoint }
}

export type Assembly = ReturnType<typeof assemble>
