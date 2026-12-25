import type { Apply, Vector } from 'kit/math/discrete'
import { edgeOf, type Halfedges } from '../common/halfedges.ts'
import { cross, inner, point, subtract, type Triple } from '../common/triangle.ts'

/** Twice the area over the longest side squared, for a triangle too thin to use. */
const thinnest = 1e-13

/** Linear finite elements on a triangle surface in R³, with or without
 * boundary. Boundary terms are left out, which is the Neumann condition. */
export function assemble(H: Halfedges, x: Vector, faces: Uint32Array) {
  const mass = new Float64Array(H.vertices)
  const mixed = new Float64Array(H.vertices)
  const defect = new Float64Array(H.vertices).fill(2 * Math.PI)
  const weights = new Float64Array(H.edges)

  for (let f = 0; f < H.triangles; f++) {
    const { corners, points: [p, q, r], normal, twiceArea } = triangle(f)
    const longest = Math.max(squaredDistance(p, q), squaredDistance(q, r), squaredDistance(r, p))
    if (!(twiceArea > thinnest * longest)) throw new RangeError('Degenerate triangle ' + f)
    if (!normal.every(Number.isFinite)) throw new RangeError('Triangle ' + f + ' is too large')

    // At each corner, dots[k] / twiceArea is the cotangent of its angle.
    const dots = [
      inner(subtract(q, p), subtract(r, p)),
      inner(subtract(r, q), subtract(p, q)),
      inner(subtract(p, r), subtract(q, r)),
    ]
    const squares = [squaredDistance(q, r), squaredDistance(r, p), squaredDistance(p, q)]
    const obtuse = dots.findIndex(d => d < 0)
    const first = H.first[f]!
    const across = [H.next[first]!, H.previous[first]!, first].map(edgeOf)
    for (let k = 0; k < 3; k++) {
      const i = corners[k]!
      mass[i]! += twiceArea / 6
      defect[i]! -= Math.atan2(twiceArea, dots[k]!)
      weights[across[k]!]! += dots[k]! / (2 * twiceArea)
      if (obtuse >= 0) {
        mixed[i]! += twiceArea / (k === obtuse ? 4 : 8)
      } else {
        const wedge = squares[k]! * dots[k]! / (8 * twiceArea)
        mixed[corners[(k + 1) % 3]!]! += wedge
        mixed[corners[(k + 2) % 3]!]! += wedge
      }
    }
  }

  const diagonal = new Float64Array(H.vertices)
  let length = 0
  for (let e = 0; e < H.edges; e++) {
    const i = H.tail[2 * e]!
    const j = H.tail[2 * e + 1]!
    diagonal[i]! += weights[e]!
    diagonal[j]! += weights[e]!
    length += Math.sqrt(squaredDistance(point(x, i), point(x, j)))
  }

  function triangle(f: number) {
    const corners = [faces[3 * f]!, faces[3 * f + 1]!, faces[3 * f + 2]!] as const
    const points = corners.map(i => point(x, i)) as [Triple, Triple, Triple]
    const [p, q, r] = points
    const normal = cross(subtract(q, p), subtract(r, p))
    return { corners, points, normal, twiceArea: Math.hypot(...normal) }
  }

  /** The gradients of the three barycentric coordinates on triangle f. */
  function hatGradients(f: number) {
    const { corners, points, normal, twiceArea } = triangle(f)
    const gradients = points.map((_, k) => {
      const from = points[(k + 1) % 3]!
      const to = points[(k + 2) % 3]!
      return cross(normal, subtract(to, from)).map(v => v / twiceArea ** 2)
    })
    return { corners, gradients, area: twiceArea / 2 }
  }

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

  return {
    mesh: { x, faces }, connectivity: H,
    mass, mixed, defect, weights, diagonal, stiffness, gradient, adjoint,
    area: mass.reduce((sum, m) => sum + m, 0),
    h: length / H.edges,
  }
}

function squaredDistance(p: Triple, q: Triple) {
  const d = subtract(p, q)
  return inner(d, d)
}

export type Assembly = ReturnType<typeof assemble>
