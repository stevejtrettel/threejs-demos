import { canFlip } from './connectivity.ts'
import { link, opposite, outside, twin, type Halfedges } from './halfedges.ts'

/** The triangles abc and bad on the two sides of h, which runs from a to b.
 * Throws if the edge cannot be flipped. */
export function flipCorners(H: Halfedges, h: number) {
  checkHalfedge(H, h)
  const t = twin(h)
  if (outside(H, h) || outside(H, t)) throw new RangeError('Cannot flip a boundary edge')
  if (!canFlip(H, h)) throw new RangeError('The new diagonal is already an edge')
  const a = H.tail[h]!
  const b = H.tail[t]!
  const c = opposite(H, h)
  const d = opposite(H, t)
  return { a, b, c, d, faces: [H.face[h]!, H.face[t]!] as const }
}

export type Corners = ReturnType<typeof flipCorners>

/** Replace the edge ab between triangles abc and bad by the other diagonal.
 * The triangles become cdb and dca and keep their numbers. The edge keeps its
 * number too, so h then runs from c to d. */
export function flipEdge(H: Halfedges, h: number) {
  const corners = flipCorners(H, h)
  const { a, b, c, d, faces } = corners
  const t = twin(h)
  const bc = H.next[h]!
  const ca = H.previous[h]!
  const ad = H.next[t]!
  const db = H.previous[t]!
  if (H.leaving[a] === h) H.leaving[a] = ad
  if (H.leaving[b] === t) H.leaving[b] = bc
  H.tail[h] = c
  H.tail[t] = d
  setTriangle(H, faces[0], [h, db, bc])
  setTriangle(H, faces[1], [t, ca, ad])
  return corners
}

/** Put a new vertex m on the edge ab, splitting the triangles beside it. The
 * vertex gets the next number, and everything else keeps its own. Halfedge h
 * then runs from a to m. */
export function splitEdge(H: Halfedges, h: number) {
  checkHalfedge(H, h)
  if (outside(H, h)) h = twin(h)
  const t = twin(h)
  const a = H.tail[h]!
  const b = H.tail[t]!
  const f = H.face[h]!
  const g = H.face[t]!
  const bc = H.next[h]!
  const ca = H.previous[h]!
  const ad = H.next[t]!
  const db = H.previous[t]!
  const inside = g >= 0
  reserve(H, inside ? 3 : 2)

  const m = H.vertices++
  const mb = addEdge(H, m, b)
  const mc = addEdge(H, m, H.tail[ca]!)
  H.tail[t] = m
  H.leaving[m] = t
  if (H.leaving[b] === t) H.leaving[b] = twin(mb)
  setTriangle(H, f, [h, mc, ca])
  setTriangle(H, H.triangles++, [mb, bc, twin(mc)])
  if (inside) {
    const md = addEdge(H, m, H.tail[db]!)
    setTriangle(H, g, [t, ad, twin(md)])
    setTriangle(H, H.triangles++, [twin(mb), md, db])
  } else {
    H.face[twin(mb)] = g
    link(H, db, twin(mb))
    link(H, twin(mb), t)
  }
  return { a, b, vertex: m }
}

export type Split = ReturnType<typeof splitEdge>

export function checkHalfedge(H: Halfedges, h: number) {
  if (!Number.isInteger(h) || h < 0 || h >= 2 * H.edges)
    throw new RangeError('Invalid halfedge ' + h)
}

function setTriangle(H: Halfedges, f: number, sides: readonly [number, number, number]) {
  H.first[f] = sides[0]
  for (let k = 0; k < 3; k++) {
    H.face[sides[k]!] = f
    link(H, sides[k]!, sides[(k + 1) % 3]!)
  }
}

function addEdge(H: Halfedges, from: number, to: number) {
  const h = 2 * H.edges++
  H.tail[h] = from
  H.tail[twin(h)] = to
  return h
}

/** Make room for one vertex, two triangles and some edges. */
function reserve(H: Halfedges, edges: number) {
  const halfedges = 2 * (H.edges + edges)
  H.tail = grow(H.tail, halfedges)
  H.next = grow(H.next, halfedges)
  H.previous = grow(H.previous, halfedges)
  H.face = grow(H.face, halfedges)
  H.first = grow(H.first, H.triangles + 2)
  H.leaving = grow(H.leaving, H.vertices + 1)
}

/** Leave spare room, so that a long run of splits rarely copies the arrays. */
export function grow<A extends Int32Array | Float64Array>(values: A, length: number): A {
  if (values.length >= length) return values
  const longer = new (values.constructor as new (length: number) => A)(Math.ceil(1.5 * length))
  longer.set(values)
  return longer
}
