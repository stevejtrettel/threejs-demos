import { cycle, fan, head, link, opposite, outside, twin, type Halfedges } from './halfedges.ts'

/** Pair the sides of the triangles, then trace the boundary loops.
 * Accepts several components and any number of boundary loops. */
export function halfedges(vertices: number, faces: Uint32Array): Halfedges {
  if (!faces.length) throw new RangeError('Expected at least one triangle')
  const { sides, edges } = pairSides(vertices, faces)
  const H: Halfedges = {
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
  if (2 * edges > faces.length) traceBoundary(H)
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
    if (a === b) throw new RangeError('A triangle repeats a vertex')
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
function traceBoundary(H: Halfedges) {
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

function check(condition: boolean, message: string) {
  if (!condition) throw new RangeError(message)
}

/** Check that the halfedges split into face cycles, and separately into one
 * fan per vertex. Two closed surfaces glued at a single vertex pass the first
 * check and fail the second. */
export function validate(H: Halfedges) {
  const size = 2 * H.edges
  const visits = new Uint8Array(size)
  for (let f = -H.loops.length; f < H.triangles; f++) {
    const start = f < 0 ? H.loops[-1 - f]! : H.first[f]!
    let length = 0
    for (const h of cycle(H, start)) {
      check(h >= 0 && h < size && visits[h] === 0 && H.face[h] === f, 'Broken face cycle')
      const next = H.next[h]!
      check(H.tail[next] === head(H, h) && H.previous[next] === h, 'Broken face cycle')
      if (f >= 0 && !outside(H, twin(h)))
        check(opposite(H, h) !== opposite(H, twin(h)), 'Two triangles have the same vertices')
      visits[h] = 1
      length++
    }
    check(f < 0 ? length >= 3 : length === 3, 'Broken face cycle')
  }
  for (let v = 0; v < H.vertices; v++) {
    const start = H.leaving[v]!
    check(start >= 0, 'Vertex ' + v + ' is in no triangle')
    for (const h of fan(H, v)) {
      check(visits[h] === 1 && H.tail[h] === v, 'Broken vertex fan')
      check(h === start || !outside(H, h), 'Broken vertex fan')
      visits[h] = 2
    }
  }
  check(
    visits.every(count => count === 2),
    'Surfaces meet at a single vertex',
  )
}
