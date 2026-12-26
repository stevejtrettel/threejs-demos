import { connectivity, flip as flipEdge, meshMetric, sample, type MeshMetric } from 'kit/mesh'
import type { MeshField, TriangleMesh } from 'kit/mesh-fields'

/** Pick a patch in the visible hemisphere of our fixed view. */
export function patch({ mesh }: MeshMetric) {
  const score = sample(mesh, (x, y, z) => 0.62 * x + 0.21 * y + 0.76 * z)
  const { faces } = mesh.geometry()
  let best = -Infinity,
    face = 0
  for (let i = 0; i < mesh.triangles; i++) {
    const sum = score.at(faces[3 * i]!) + score.at(faces[3 * i + 1]!) + score.at(faces[3 * i + 2]!)
    if (sum > best) {
      best = sum
      face = i
    }
  }
  return face
}

/** The smaller 4√3 A / Σℓ² of two triangles. It is 1 for equilateral ones. */
function quality(mesh: TriangleMesh, pair: readonly number[]) {
  const { x, faces } = mesh.geometry()
  return Math.min(
    ...pair.map(face => {
      const ids = faces.subarray(3 * face, 3 * face + 3)
      const side = (i: number, j: number) =>
        Math.hypot(...[0, 1, 2].map(k => x[3 * i + k]! - x[3 * j + k]!))
      const a = side(ids[0]!, ids[1]!),
        b = side(ids[1]!, ids[2]!),
        c = side(ids[2]!, ids[0]!)
      const s = (a + b + c) / 2
      return (
        (4 * Math.sqrt(3) * Math.sqrt(s * (s - a) * (s - b) * (s - c))) / (a * a + b * b + c * c)
      )
    }),
  )
}

/** One diagonal exchange on our convex spherical sample. The shared edge
 * is the first oriented edge of face i. Flipping face i again undoes it
 * combinatorially, but still produces a fresh mesh. */
export function flip(before: MeshMetric, i: number) {
  const C = connectivity(before.mesh)
  const { after, faces, removed, added, interpolate, conserve, carry } = flipEdge(C, C.side(i, 0))
  function transfer(u: MeshField, policy: 'interpolate' | 'conserve') {
    if (policy !== 'interpolate' && policy !== 'conserve')
      throw new TypeError('Unknown transfer policy')
    return policy === 'conserve' ? conserve(u) : interpolate(u)
  }
  return {
    before,
    after: meshMetric(after),
    transfer,
    transport: carry,
    faces,
    oldEdge: removed,
    newEdge: added,
    oldQuality: quality(before.mesh, faces),
    newQuality: quality(after, faces),
  }
}
