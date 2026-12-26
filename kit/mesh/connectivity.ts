import type { TriangleMesh } from 'kit/mesh-fields'
import { halfedges } from './build.ts'
import { contractionProblem } from './contract.ts'
import {
  cycle,
  fan,
  find,
  head,
  onBoundary,
  opposite,
  outside,
  twin,
  type Halfedges,
} from './halfedges.ts'

/** Walk around an oriented triangle surface by its halfedges.
 *
 * A halfedge is an edge with a direction. Halfedges 2e and 2e+1 are the two
 * directions of edge e. Each has a triangle on its left, or runs along the
 * outside of the boundary. */
export interface Connectivity {
  readonly vertices: number
  readonly edges: number
  readonly triangles: number
  /** Vertices − edges + triangles. */
  readonly euler: number
  tail(h: number): number
  head(h: number): number
  /** The same edge in the other direction. */
  twin(h: number): number
  /** The next halfedge around the triangle, or along the boundary loop. */
  next(h: number): number
  previous(h: number): number
  /** The triangle on the left of h, or undefined outside the boundary. */
  face(h: number): number | undefined
  /** The vertex across the triangle from h, or undefined outside the boundary. */
  opposite(h: number): number | undefined
  /** The side of a triangle from its corner 0, 1 or 2 to the next corner. */
  side(face: number, corner: number): number
  /** The halfedges leaving a vertex now, in clockwise order. At the boundary
   * the first one runs along the outside. The list stays the same if you edit
   * while going through it. */
  fan(vertex: number): number[]
  /** The halfedge from a to b, if they are neighbors. */
  find(a: number, b: number): number | undefined
  onBoundary(vertex: number): boolean
  /** The vertices of each boundary loop, with the surface on the left. */
  loops(): number[][]
  /** Whether h has two triangles whose other diagonal is not yet an edge. */
  flippable(h: number): boolean
  /** Whether the edge h can shrink to a point and leave a surface. */
  contractible(h: number): boolean
}

/** Connectivity of one mesh, which never changes. Edits start from here. */
export interface MeshConnectivity extends Connectivity {
  readonly mesh: TriangleMesh
}

const arrays = new WeakMap<Connectivity, Halfedges>()

/** Pair the triangles of a mesh along their edges. Throws if they do not form
 * an oriented surface, with or without boundary. Halfedge numbers depend only
 * on the order of the triangles. */
export function connectivity(mesh: TriangleMesh): MeshConnectivity {
  const H = halfedges(mesh.vertices, mesh.geometry().faces)
  const C = Object.freeze(Object.assign(walker(H), { mesh }))
  arrays.set(C, H)
  return C
}

/** The arrays behind C. Copy them before writing. */
export function halfedgesOf(C: MeshConnectivity) {
  const H = arrays.get(C)
  if (!H) throw new TypeError('Expected the connectivity of a mesh')
  return H
}

/** Read arrays that may still be edited. */
export function walker(H: Halfedges): Connectivity {
  /** Reject numbers past the end, which typed arrays would read as undefined. */
  function within(i: number, count: number, name: string) {
    if (!Number.isInteger(i) || i < 0 || i >= count)
      throw new RangeError('Invalid ' + name + ' ' + i)
    return i
  }
  const halfedge = (h: number) => within(h, 2 * H.edges, 'halfedge')
  const vertex = (v: number) => within(v, H.vertices, 'vertex')
  return {
    get vertices() {
      return H.vertices
    },
    get edges() {
      return H.edges
    },
    get triangles() {
      return H.triangles
    },
    get euler() {
      return H.vertices - H.edges + H.triangles
    },
    tail: h => H.tail[halfedge(h)]!,
    head: h => head(H, halfedge(h)),
    twin: h => twin(halfedge(h)),
    next: h => H.next[halfedge(h)]!,
    previous: h => H.previous[halfedge(h)]!,
    face: h => (outside(H, halfedge(h)) ? undefined : H.face[h]!),
    opposite: h => (outside(H, halfedge(h)) ? undefined : opposite(H, h)),
    side(face, corner) {
      const first = H.first[within(face, H.triangles, 'triangle')]!
      return [first, H.next[first]!, H.previous[first]!][within(corner, 3, 'corner')]!
    },
    fan: v => [...fan(H, vertex(v))],
    find: (a, b) => find(H, vertex(a), vertex(b)),
    onBoundary: v => onBoundary(H, vertex(v)),
    // Outside halfedges keep the surface on their right.
    loops: () =>
      Array.from(H.loops, start => Array.from(cycle(H, start), h => H.tail[h]!).reverse()),
    flippable: h => canFlip(H, halfedge(h)),
    contractible: h => contractionProblem(H, halfedge(h)) === undefined,
  }
}

/** A second edge between the same two vertices would not be allowed. */
export function canFlip(H: Halfedges, h: number) {
  if (outside(H, h) || outside(H, twin(h))) return false
  return find(H, opposite(H, h), opposite(H, twin(h))) === undefined
}
