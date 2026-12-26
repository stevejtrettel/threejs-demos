import type { Apply, Vector } from 'kit/math/discrete'
import type { Halfedges } from './halfedges.ts'

/** The map (Ku)ᵢ = Σ wₑ(uᵢ − uⱼ), over the edges e from i to its neighbors j. */
export function edgeLaplacian(H: Halfedges, weights: Vector) {
  const diagonal = new Float64Array(H.vertices)
  for (let e = 0; e < H.edges; e++) {
    diagonal[H.tail[2 * e]!]! += weights[e]!
    diagonal[H.tail[2 * e + 1]!]! += weights[e]!
  }
  const stiffness: Apply = (u, out) => {
    out.fill(0)
    for (let e = 0; e < H.edges; e++) {
      const i = H.tail[2 * e]!
      const j = H.tail[2 * e + 1]!
      const flow = weights[e]! * (u[i]! - u[j]!)
      out[i]! += flow
      out[j]! -= flow
    }
  }
  return { diagonal, stiffness }
}
