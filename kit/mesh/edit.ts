import { triangleMesh, type MeshField, type MeshPoint, type TriangleMesh } from 'kit/mesh-fields'
import { flipEdge, splitEdge } from './change.ts'
import { halfedgesOf, type MeshConnectivity } from './connectivity.ts'
import { copy, faceList } from './halfedges.ts'
import { flipPatch, keepIntegral, withMidpoint } from './transfer.ts'

/** Replace the edge h by the other diagonal of its two triangles. The old mesh
 * and its fields stay as they were. For many edits in a row use `meshEdits`. */
export function flip(C: MeshConnectivity, h: number) {
  const before = C.mesh
  const { x } = before.geometry()
  const H = copy(halfedgesOf(C))
  const corners = flipEdge(H, h)
  const { a, b, c, d, faces } = corners
  const after = triangleMesh({ x, faces: faceList(H) })

  /** Keep the integral, by adding one number at the four corners. */
  function conserve(u: MeshField) {
    const values = valuesBefore(before, u)
    keepIntegral(halfedgesOf(C), x, flipPatch(corners))(values)
    return after.field(values)
  }
  /** Carry a point to the new mesh, unless its triangle is gone. */
  function carry(p: MeshPoint) {
    if (p.mesh !== before) throw new TypeError('Expected a point on the predecessor mesh')
    if (faces.includes(p.face)) return undefined
    return after.point(p.face, p.weights)
  }
  return {
    before,
    after,
    /** The two triangles that changed. */
    faces,
    /** The ends of the old edge and of the new one. */
    removed: [a, b] as const,
    added: [c, d] as const,
    /** Keep every vertex value. */
    interpolate: (u: MeshField) => after.field(valuesBefore(before, u)),
    conserve,
    carry,
  }
}

/** Put a new vertex at the midpoint of the edge h. The surface in space and
 * the functions on it are unchanged, so every integral is too. */
export function split(C: MeshConnectivity, h: number) {
  const before = C.mesh
  const { x } = before.geometry()
  const H = copy(halfedgesOf(C))
  const change = splitEdge(H, h)
  const after = triangleMesh({
    x: withMidpoint(x, change, 3).slice(0, 3 * H.vertices),
    faces: faceList(H),
  })
  return {
    before,
    after,
    vertex: change.vertex,
    interpolate: (u: MeshField) =>
      after.field(withMidpoint(valuesBefore(before, u), change).slice(0, H.vertices)),
  }
}

function valuesBefore(before: TriangleMesh, u: MeshField) {
  if (u.mesh !== before) throw new TypeError('Expected a field on the predecessor mesh')
  return u.coefficients()
}
