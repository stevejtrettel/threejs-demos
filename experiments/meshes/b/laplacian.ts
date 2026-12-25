import { kernels, type Apply, type Vector } from 'kit/math/discrete'
import { edgeOf, type Halfedges } from '../common/halfedges.ts'

/** The straight distance along each edge. */
export function edgeLengths(H: Halfedges, x: Vector) {
  if (x.length !== 3 * H.vertices) throw new RangeError('Expected one position per vertex')
  return Float64Array.from({ length: H.edges }, (_, e) => kernels.length(x, H.tail[2 * e]!, H.tail[2 * e + 1]!))
}

/** Half the sum of the cotangents opposite each edge, and one third of the
 * triangle areas around each vertex. Only lengths are used, so the triangles
 * need not come from positions in space. */
export function cotangentWeights(H: Halfedges, lengths: Vector) {
  if (lengths.length !== H.edges) throw new RangeError('Expected one length per edge')
  const weights = new Float64Array(H.edges)
  const mass = new Float64Array(H.vertices)
  for (let f = 0; f < H.triangles; f++) {
    const first = H.first[f]!
    const sides = [first, H.next[first]!, H.previous[first]!]
    const [a, b, c] = sides.map(h => lengths[edgeOf(h)]!) as [number, number, number]
    const s = (a + b + c) / 2
    const area = Math.sqrt(s * (s - a) * (s - b) * (s - c))
    if (!(area > 0 && Number.isFinite(area))) throw new RangeError('Triangle inequality fails on triangle ' + f)
    const squares = a * a + b * b + c * c
    for (const h of sides) {
      const e = edgeOf(h)
      weights[e]! += (squares - 2 * lengths[e]! ** 2) / (8 * area)
      mass[H.tail[h]!]! += area / 3
    }
  }
  return { weights, mass }
}

/** The operator u ↦ Σ w (u_i − u_j) over the edges at each vertex. It uses
 * the connectivity at the time of the call. */
export function laplacian(H: Halfedges, weights: Vector) {
  if (weights.length !== H.edges) throw new RangeError('Expected one weight per edge')
  const ends = H.tail.slice(0, 2 * H.edges)
  const diagonal = new Float64Array(H.vertices)
  weights.forEach((w, e) => {
    diagonal[ends[2 * e]!]! += w
    diagonal[ends[2 * e + 1]!]! += w
  })
  const stiffness: Apply = (u, out) => {
    out.fill(0)
    for (let e = 0; e < weights.length; e++) {
      const i = ends[2 * e]!
      const j = ends[2 * e + 1]!
      const flow = weights[e]! * (u[i]! - u[j]!)
      out[i]! += flow
      out[j]! -= flow
    }
  }
  return { diagonal, stiffness }
}
