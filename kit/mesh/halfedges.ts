/** The connectivity of an oriented triangle surface, as arrays.
 *
 * Halfedges 2e and 2e+1 are the two directions of edge e. One inside the
 * surface belongs to the triangle on its left. One outside belongs to a
 * boundary loop, and loop k has the face code −1−k. So every halfedge has a
 * twin, a successor and a predecessor, including along the boundary.
 *
 * Edits write to these arrays, so they stay inside this folder. Arrays may be
 * longer than the counts say, to leave room for more edits. */
export interface Halfedges {
  vertices: number
  edges: number
  triangles: number
  tail: Int32Array
  next: Int32Array
  previous: Int32Array
  face: Int32Array
  /** One halfedge leaving each vertex. On the boundary it is the outside one. */
  leaving: Int32Array
  /** The halfedge at the first corner of each triangle. */
  first: Int32Array
  /** One halfedge on each boundary loop. */
  loops: Int32Array
}

export const twin = (h: number) => h ^ 1
export const head = (H: Halfedges, h: number) => H.tail[twin(h)]!
/** True when h runs along a boundary loop instead of a triangle. */
export const outside = (H: Halfedges, h: number) => H.face[h]! < 0
export const onBoundary = (H: Halfedges, v: number) => outside(H, H.leaving[v]!)

/** The vertex across from h in its triangle. */
export const opposite = (H: Halfedges, h: number) => H.tail[H.previous[h]!]!

/** Follow the triangle or boundary loop containing h. */
export function* cycle(H: Halfedges, start: number) {
  let h = start
  do {
    yield h
    h = H.next[h]!
  } while (h !== start)
}

/** The halfedges leaving v, in clockwise order around it. */
export function* fan(H: Halfedges, v: number) {
  const start = H.leaving[v]!
  let h = start
  do {
    yield h
    h = H.next[twin(h)]!
  } while (h !== start)
}

/** The halfedge from a to b, if there is one. */
export function find(H: Halfedges, a: number, b: number) {
  for (const h of fan(H, a)) {
    if (head(H, h) === b) return h
  }
  return undefined
}

export function link(H: Halfedges, h: number, next: number) {
  H.next[h] = next
  H.previous[next] = h
}

/** Vertex triples, each starting at its triangle's first corner. */
export function faceList(H: Halfedges) {
  const faces = new Uint32Array(3 * H.triangles)
  for (let f = 0; f < H.triangles; f++) {
    const h = H.first[f]!
    faces[3 * f] = H.tail[h]!
    faces[3 * f + 1] = head(H, h)
    faces[3 * f + 2] = opposite(H, h)
  }
  return faces
}

export function copy(H: Halfedges): Halfedges {
  return {
    ...H,
    tail: H.tail.slice(),
    next: H.next.slice(),
    previous: H.previous.slice(),
    face: H.face.slice(),
    leaving: H.leaving.slice(),
    first: H.first.slice(),
    loops: H.loops.slice(),
  }
}

/** Whether a path along edges joins every vertex to one of the given ones. */
export function reaches(H: Halfedges, starts: Iterable<number>) {
  const seen = new Uint8Array(H.vertices)
  const pending: number[] = []
  let count = 0
  function visit(v: number) {
    if (seen[v]) return
    seen[v] = 1
    count++
    pending.push(v)
  }
  for (const v of starts) visit(v)
  while (pending.length) {
    for (const h of fan(H, pending.pop()!)) visit(head(H, h))
  }
  return count === H.vertices
}
