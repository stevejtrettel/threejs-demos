/** The connectivity of an oriented triangle surface, without coordinates.
 *
 * Halfedges 2e and 2e+1 are the two directions of edge e. Each one inside
 * the surface belongs to the triangle on its left. Each one outside belongs
 * to a boundary loop, and loop k has the face code −1−k. So every halfedge
 * has a twin, a successor and a predecessor, including along the boundary. */
export interface Halfedges {
  /** Counts edits made in place. */
  revision: number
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
export const edgeOf = (h: number) => h >> 1
export const head = (H: Halfedges, h: number) => H.tail[twin(h)]!
/** True when h runs along a boundary loop instead of a triangle. */
export const outside = (H: Halfedges, h: number) => H.face[h]! < 0
export const onBoundary = (H: Halfedges, v: number) => outside(H, H.leaving[v]!)
export const eulerCharacteristic = (H: Halfedges) => H.vertices - H.edges + H.triangles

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

/** The halfedges leaving v, in order around it. */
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
export function triangles(H: Halfedges) {
  const faces = new Uint32Array(3 * H.triangles)
  for (let f = 0; f < H.triangles; f++) {
    const h = H.first[f]!
    faces[3 * f] = H.tail[h]!
    faces[3 * f + 1] = head(H, h)
    faces[3 * f + 2] = opposite(H, h)
  }
  return faces
}

/** Pair the sides of the triangles, then trace the boundary loops.
 * Accepts several components and any number of boundary loops. */
export function halfedges(vertices: number, faces: Uint32Array): Halfedges {
  if (!Number.isSafeInteger(vertices) || vertices < 3 || !faces.length || faces.length % 3)
    throw new RangeError('Invalid mesh counts')
  const { sides, edges } = pairSides(vertices, faces)
  const H: Halfedges = {
    revision: 0,
    vertices,
    edges,
    triangles: faces.length / 3,
    tail: new Int32Array(2 * edges),
    next: new Int32Array(2 * edges).fill(-1),
    previous: new Int32Array(2 * edges).fill(-1),
    face: new Int32Array(2 * edges),
    leaving: new Int32Array(vertices).fill(-1),
    first: new Int32Array(faces.length / 3),
    loops: new Int32Array(0),
  }
  for (let k = 0; k < sides.length; k++) {
    const h = sides[k]!
    H.tail[h] = faces[k]!
    H.face[h] = Math.floor(k / 3)
    H.leaving[faces[k]!] = h
    if (k % 3 === 0) H.first[k / 3] = h
    link(H, h, sides[following(k)]!)
  }
  traceBoundary(H, faces)
  validate(H)
  return H
}

const following = (corner: number) => (corner % 3 === 2 ? corner - 2 : corner + 1)

/** Number edges in order of first appearance. The first side seen is even. */
function pairSides(vertices: number, faces: Uint32Array) {
  const sides = new Int32Array(faces.length)
  const seen = new Map<number, number>()
  let edges = 0
  for (let k = 0; k < faces.length; k++) {
    const a = faces[k]!
    const b = faces[following(k)]!
    if (a >= vertices || b >= vertices || a === b) throw new RangeError('Invalid triangle')
    const key = Math.min(a, b) * vertices + Math.max(a, b)
    const partner = seen.get(key)
    if (partner === undefined) {
      seen.set(key, k)
      sides[k] = 2 * edges++
    } else if (partner < 0) {
      throw new RangeError('More than two triangles share an edge')
    } else if (faces[partner] === a) {
      throw new RangeError('Neighboring triangles have opposite orientations')
    } else {
      seen.set(key, -1)
      sides[k] = twin(sides[partner]!)
    }
  }
  return { sides, edges }
}

/** Only an odd halfedge can lack a triangle, since the first side is even. */
function traceBoundary(H: Halfedges, faces: Uint32Array) {
  if (2 * H.edges === faces.length) return
  const outward = new Map<number, number>()
  for (let h = 1; h < 2 * H.edges; h += 2) {
    if (H.next[h] !== -1) continue
    const v = H.tail[H.next[twin(h)]!]!
    if (outward.has(v)) throw new RangeError('The boundary touches itself at a vertex')
    outward.set(v, h)
    H.tail[h] = v
    H.leaving[v] = h
  }
  const loops: number[] = []
  for (const start of outward.values()) {
    if (H.next[start] !== -1) continue
    loops.push(start)
    let h = start
    do {
      const next = outward.get(head(H, h))!
      link(H, h, next)
      H.face[h] = -loops.length
      h = next
    } while (h !== start)
  }
  H.loops = Int32Array.from(loops)
}

/** Check that the halfedges split into face cycles, and separately into one
 * fan per vertex. Two closed surfaces glued at a single vertex pass the first
 * check and fail the second. */
export function validate(H: Halfedges) {
  const size = 2 * H.edges
  const visits = new Uint8Array(size)
  function check(condition: boolean, message: string) {
    if (!condition) throw new RangeError(message)
  }
  for (let f = -H.loops.length; f < H.triangles; f++) {
    const start = f < 0 ? H.loops[-1 - f]! : H.first[f]!
    let length = 0
    for (const h of cycle(H, start)) {
      check(h >= 0 && h < size && visits[h] === 0 && H.face[h] === f, 'Broken face cycle')
      check(H.tail[H.next[h]!] === head(H, h) && H.previous[H.next[h]!] === h, 'Broken face cycle')
      if (f >= 0 && !outside(H, twin(h)))
        check(opposite(H, h) !== opposite(H, twin(h)), 'Two triangles have the same vertices')
      visits[h] = 1
      length++
    }
    check(f < 0 ? length >= 3 : length === 3, 'Broken face cycle')
  }
  for (let v = 0; v < H.vertices; v++) {
    const start = H.leaving[v]!
    check(start >= 0, 'Unused vertex')
    for (const h of fan(H, v)) {
      check(visits[h] === 1 && H.tail[h] === v, 'Broken vertex fan')
      check(h === start || !outside(H, h), 'Broken vertex fan')
      visits[h] = 2
    }
  }
  check(visits.every(count => count === 2), 'Surfaces meet at a single vertex')
}
