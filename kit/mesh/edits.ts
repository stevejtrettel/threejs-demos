import { triangleMesh, type MeshField } from 'kit/mesh-fields'
import { checkHalfedge, flipCorners, flipEdge, splitEdge } from './change.ts'
import { contractEdge, contractionProblem } from './contract.ts'
import { halfedgesOf, walker, type Connectivity, type MeshConnectivity } from './connectivity.ts'
import { copy, faceList } from './halfedges.ts'
import { values } from './metric.ts'
import { contractionPatch, flipPatch, keepIntegral, movePatch, withMidpoint, type Patch } from './transfer.ts'
import { point, type Triple } from './triangle.ts'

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

  /** Correct the conserved fields for an edit about to happen. */
  function conserve(patch: () => Patch) {
    if (!conserved.size) return
    const correct = keepIntegral(H, x, patch())
    for (const u of conserved.values()) correct(u)
  }
  function checkVertex(vertex: number) {
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= H.vertices) throw new RangeError('Invalid vertex')
  }

  return {
    /** Walk around the surface as it is now. */
    connectivity: walker(H) as Connectivity,
    position(vertex: number) {
      checkVertex(vertex)
      return point(x, vertex)
    },
    /** Put a vertex somewhere else. Its values go with it. */
    move(vertex: number, position: Readonly<Triple>) {
      checkVertex(vertex)
      if (position.length !== 3 || !position.every(Number.isFinite)) throw new RangeError('Invalid position')
      conserve(() => movePatch(H, x, vertex, position))
      x.set(position, 3 * vertex)
    },
    /** Replace the edge h by the other diagonal of its two triangles. The
     * edge keeps its number. Throws, and changes nothing, if it cannot. */
    flip(h: number) {
      const corners = flipCorners(H, h)
      conserve(() => flipPatch(corners))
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
    /** Whether the edge h can shrink to a point and leave a surface. */
    contractible(h: number) {
      checkHalfedge(H, h)
      return contractionProblem(H, h) === undefined
    },
    /** Shrink the edge h to a point. Its tail disappears, and its head keeps
     * its position and values. Numbers stay without gaps, so the last vertex
     * may move into the empty place, and edges and triangles likewise. Returns
     * the number the head has now, and the vertex that moved, if any. */
    contract(h: number) {
      checkHalfedge(H, h)
      const problem = contractionProblem(H, h)
      if (problem) throw new RangeError('Cannot contract this edge. ' + problem)
      conserve(() => contractionPatch(H, h))
      const change = contractEdge(H, h)
      if (change.moved) {
        const { from, to } = change.moved
        x.copyWithin(3 * to, 3 * from, 3 * from + 3)
        for (const u of [...conserved.values(), ...interpolated.values()]) u[to] = u[from]!
      }
      return change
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
