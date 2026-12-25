import { triangleMesh, type MeshField, type MeshPoint, type TriangleMesh } from 'kit/mesh-fields'
import { append } from '../common/append.ts'
import { areaGained, conservingOffset, flippable, massBeside } from '../common/flip.ts'
import { halfedges, head, opposite, outside, twin } from '../common/halfedges.ts'

/** Connectivity of a mesh, for walking around it and choosing edits. */
export function connectivity(mesh: TriangleMesh) {
  return { mesh, ...halfedges(mesh.vertices, mesh.geometry().faces) }
}

export type Connectivity = ReturnType<typeof connectivity>

function valuesBefore(mesh: TriangleMesh, u: MeshField) {
  if (u.mesh !== mesh) throw new TypeError('Expected a field on the mesh before this edit')
  return u.coefficients()
}

/** Replace the edge h by the other diagonal of its two triangles.
 * The old mesh and its fields stay as they were. */
export function flip(H: Connectivity, h: number) {
  const before = H.mesh
  const pair = flippable(H, h)
  const { a, b, c, d, faces: [f, g] } = pair
  const { x, faces } = before.geometry()
  faces.set([c, d, b], 3 * f)
  faces.set([d, c, a], 3 * g)
  const after = triangleMesh({ x, faces })

  /** Keep every vertex value. */
  function interpolate(u: MeshField) {
    return after.field(valuesBefore(before, u))
  }
  /** Keep the integral, by one common change at the four corners. */
  function conserve(u: MeshField) {
    const values = valuesBefore(before, u)
    const mass = massBeside(H, x, pair) + areaGained(x, pair)
    const offset = conservingOffset(x, values, pair, mass)
    for (const v of [a, b, c, d]) values[v]! += offset
    return after.field(values)
  }
  /** Carry a point to the new mesh, unless its triangle is gone. */
  function carry(p: MeshPoint) {
    if (p.mesh !== before) throw new TypeError('Expected a point on the mesh before this edit')
    if (p.face === f || p.face === g) return undefined
    return after.point(p.face, p.weights)
  }
  return { before, after, removed: [a, b] as const, added: [c, d] as const, interpolate, conserve, carry }
}

/** Put a new vertex at the midpoint of the edge h. The surface in space is
 * unchanged, so interpolation also keeps every integral. */
export function split(H: Connectivity, h: number) {
  const before = H.mesh
  if (outside(H, h)) h = twin(h)
  const { x, faces } = before.geometry()
  const a = H.tail[h]!
  const b = head(H, h)
  const vertex = before.vertices
  const midpoint = [0, 1, 2].map(k => (x[3 * a + k]! + x[3 * b + k]!) / 2)

  const added: number[] = []
  for (const [side, from, to] of [[h, a, b], [twin(h), b, a]] as const) {
    if (outside(H, side)) continue
    const apex = opposite(H, side)
    // The half at vertex a keeps the old triangle's number.
    const halves = [[from, vertex, apex], [vertex, to, apex]]
    if (from !== a) halves.reverse()
    faces.set(halves[0]!, 3 * H.face[side]!)
    added.push(...halves[1]!)
  }
  const after = triangleMesh({ x: append(x, midpoint), faces: append(faces, added) })

  function interpolate(u: MeshField) {
    const values = valuesBefore(before, u)
    return after.field(append(values, [(values[a]! + values[b]!) / 2]))
  }
  return { before, after, vertex, interpolate }
}
