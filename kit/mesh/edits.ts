import { triangleMesh, type MeshField } from 'kit/mesh-fields'
import { flipCorners, flipEdge, splitEdge } from './change.ts'
import { halfedgesOf, walker, type Connectivity, type MeshConnectivity } from './connectivity.ts'
import { copy, faceList } from './halfedges.ts'
import { values } from './metric.ts'
import { keepIntegral, withMidpoint } from './transfer.ts'
import { point } from './triangle.ts'

type Fields<Name extends string> = Readonly<Record<Name, MeshField>>

/** Make many edits, then one new mesh.
 *
 * This owns a private copy of the mesh. Every edit carries every field along,
 * either keeping its integral or keeping its vertex values. The starting mesh
 * and fields never change. */
export function meshEdits<C extends string = never, I extends string = never>(
  start: MeshConnectivity,
  fields: { conserve?: Fields<C>, interpolate?: Fields<I> } = {},
) {
  const H = copy(halfedgesOf(start))
  let { x } = start.mesh.geometry()
  const conserved = copyValues(start, fields.conserve)
  const interpolated = copyValues(start, fields.interpolate)
  for (const name of conserved.keys()) {
    if (interpolated.has(name)) throw new RangeError('Choose one way to carry ' + name)
  }

  return {
    /** Walk around the surface as it is now. */
    connectivity: walker(H) as Connectivity,
    position(vertex: number) {
      if (!Number.isInteger(vertex) || vertex < 0 || vertex >= H.vertices) throw new RangeError('Invalid vertex')
      return point(x, vertex)
    },
    /** Replace the edge h by the other diagonal of its two triangles. The
     * edge keeps its number. Throws, and changes nothing, if it cannot. */
    flip(h: number) {
      if (conserved.size) {
        const correct = keepIntegral(H, x, flipCorners(H, h))
        for (const u of conserved.values()) correct(u)
      }
      flipEdge(H, h)
    },
    /** Put a new vertex at the midpoint of the edge h and return its number. */
    split(h: number) {
      const change = splitEdge(H, h)
      x = withMidpoint(x, change, 3)
      for (const group of [conserved, interpolated]) {
        for (const [name, u] of group) group.set(name, withMidpoint(u, change))
      }
      return change.vertex
    },
    /** The mesh as it is now, with its fields. Later edits do not affect it. */
    finish() {
      const mesh = triangleMesh({ x: x.slice(0, 3 * H.vertices), faces: faceList(H) })
      const entries = [...conserved, ...interpolated].map(([name, u]) => [name, mesh.field(u.slice(0, H.vertices))])
      return { mesh, fields: Object.fromEntries(entries) as Fields<C | I> }
    },
  }
}

function copyValues({ mesh }: MeshConnectivity, fields: Fields<string> = {}) {
  return new Map(Object.entries(fields).map(([name, u]) => [name, values(mesh, u)]))
}
