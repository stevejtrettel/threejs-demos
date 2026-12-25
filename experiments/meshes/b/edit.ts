import type { Vector } from 'kit/math/discrete'
import { append } from '../common/append.ts'
import { conservingOffset, flippable, massBeside } from '../common/flip.ts'
import { link, outside, twin, type Halfedges } from '../common/halfedges.ts'

/** What an edit did. It can update your arrays until the next edit. */
interface Change {
  readonly of: Halfedges
  readonly revision: number
}

/** Replace the edge h by the other diagonal of its two triangles, in place.
 * Vertex numbers do not change, so vertex values stay where they are. */
export function flip(H: Halfedges, h: number) {
  const pair = flippable(H, h)
  const { a, b, c, d, faces: [f, g] } = pair
  const t = twin(h)
  const bc = H.next[h]!
  const ca = H.previous[h]!
  const ad = H.next[t]!
  const db = H.previous[t]!
  if (H.leaving[a] === h) H.leaving[a] = ad
  if (H.leaving[b] === t) H.leaving[b] = bc
  H.tail[h] = c
  H.tail[t] = d
  setTriangle(H, f, [h, db, bc])
  setTriangle(H, g, [t, ca, ad])
  return { ...changed(H), pair, removed: [a, b] as const, added: [c, d] as const }
}

/** After a flip, change u at four vertices so that its integral is the same
 * as before. */
export function conserve(change: ReturnType<typeof flip>, x: Vector, u: Vector) {
  const { of: H, pair } = change
  requireLatest(change)
  const offset = conservingOffset(x, u, pair, massBeside(H, x, pair))
  for (const v of [pair.a, pair.b, pair.c, pair.d]) u[v]! += offset
}

/** Put a new vertex on the edge h, in place. It gets the next number, and
 * every existing vertex, edge and triangle keeps its own. */
export function split(H: Halfedges, h: number) {
  if (!Number.isInteger(h) || h < 0 || h >= 2 * H.edges) throw new RangeError('Invalid halfedge')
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

  const vertex = H.vertices++
  const mb = addEdge(H, vertex, b)
  const mc = addEdge(H, vertex, H.tail[ca]!)
  H.tail[t] = vertex
  H.leaving[vertex] = t
  if (H.leaving[b] === t) H.leaving[b] = twin(mb)
  setTriangle(H, f, [h, mc, ca])
  setTriangle(H, H.triangles++, [mb, bc, twin(mc)])
  if (inside) {
    const md = addEdge(H, vertex, H.tail[db]!)
    setTriangle(H, g, [t, ad, twin(md)])
    setTriangle(H, H.triangles++, [twin(mb), md, db])
  } else {
    H.face[twin(mb)] = g
    link(H, db, twin(mb))
    link(H, twin(mb), t)
  }
  return { ...changed(H), vertex, a, b }
}

/** After a split, give the new vertex the average of the two ends. Use a
 * stride of 3 for positions. Returns a longer array. */
export function appendMidpoint(change: ReturnType<typeof split>, values: Vector, stride = 1) {
  requireLatest(change)
  if (values.length !== stride * change.vertex) throw new RangeError('Expected one value per old vertex')
  const { a, b } = change
  const middle = Array.from({ length: stride }, (_, k) => (values[stride * a + k]! + values[stride * b + k]!) / 2)
  return append(values, middle)
}

function changed(H: Halfedges): Change {
  return { of: H, revision: ++H.revision }
}

function requireLatest({ of: H, revision }: Change) {
  if (H.revision !== revision) throw new RangeError('Apply each change before the next edit')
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

/** Make room for one vertex, two triangles and some edges. Spare room keeps
 * a long run of splits from copying the arrays every time. */
function reserve(H: Halfedges, edges: number) {
  const sizes = 2 * (H.edges + edges)
  H.tail = grow(H.tail, sizes)
  H.next = grow(H.next, sizes)
  H.previous = grow(H.previous, sizes)
  H.face = grow(H.face, sizes)
  H.first = grow(H.first, H.triangles + 2)
  H.leaving = grow(H.leaving, H.vertices + 1)
}

function grow(values: Int32Array, length: number) {
  if (values.length >= length) return values
  const longer = new Int32Array(Math.ceil(1.5 * length))
  longer.set(values)
  return longer
}
