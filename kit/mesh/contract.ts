import {
  cycle,
  fan,
  find,
  head,
  link,
  onBoundary,
  opposite,
  outside,
  twin,
  type Halfedges,
} from './halfedges.ts'

/** Why the edge h cannot shrink to a point, or undefined if it can.
 *
 * The ends may share only the neighbors across the edge. Otherwise two
 * triangles, or two edges, would fall together. This is the link condition of
 * Dey, Edelsbrunner, Guha and Nekhayev (1999). */
export function contractionProblem(H: Halfedges, h: number) {
  const a = H.tail[h]!
  const b = head(H, h)
  const onRim = outside(H, h) || outside(H, twin(h))
  if (!onRim && onBoundary(H, a) && onBoundary(H, b))
    return 'It would join two parts of the boundary'
  if (onBoundary(H, a) && !onBoundary(H, b)) return 'It would pull the boundary inside'
  const around = new Set(Array.from(fan(H, a), k => head(H, k)))
  const common = Array.from(fan(H, b), k => head(H, k)).filter(v => around.has(v))
  if (common.length !== (onRim ? 1 : 2)) return 'Its ends have another neighbor in common'
  if (common.length === 2) {
    const cd = find(H, common[0]!, common[1]!)
    const across = (k: number) => (outside(H, k) ? undefined : opposite(H, k))
    if (cd !== undefined && [across(cd), across(twin(cd))].every(v => v === a || v === b))
      return 'The surface is a tetrahedron'
  }
  if (onRim) {
    const k = outside(H, h) ? h : twin(h)
    if (H.next[H.next[k]!] === H.previous[k]) return 'The boundary has only three edges'
  }
  return undefined
}

/** Something that moved into a slot left empty. */
interface Move {
  from: number
  to: number
}

/** Shrink the edge h to a point. Its tail disappears and its head stays, with
 * the one or two triangles beside h.
 *
 * Numbers stay gapless: the last vertex, edges and triangles move into the
 * empty slots. Returns where the head is now, and which vertex moved. Check
 * `contractionProblem` first. */
export function contractEdge(H: Halfedges, h: number) {
  const a = H.tail[h]!
  const b = head(H, h)
  const apexes = [h, twin(h)].filter(k => !outside(H, k)).map(k => opposite(H, k))
  const nearby = [a, b, ...apexes].flatMap(v => Array.from(fan(H, v)))

  const lostEdges = [h >> 1]
  const lostFaces: number[] = []
  for (const k of [h, twin(h)]) {
    const f = H.face[k]!
    if (f < 0) {
      link(H, H.previous[k]!, H.next[k]!)
      if (H.loops[-1 - f] === k) H.loops[-1 - f] = H.next[k]!
      continue
    }
    // The other two sides of this triangle become one edge. Keep the side at
    // b, and let it take the place of the far half of the side at a.
    lostFaces.push(f)
    const [keep, drop] = k === h ? [H.next[k]!, H.previous[k]!] : [H.previous[k]!, H.next[k]!]
    lostEdges.push(drop >> 1)
    const far = twin(drop)
    replace(H, far, keep)
  }

  const kept = nearby.filter(k => !lostEdges.includes(k >> 1))
  for (const k of kept) {
    if (H.tail[k] === a) H.tail[k] = b
    H.leaving[H.tail[k]!] = k
  }
  for (const k of kept) if (outside(H, k)) H.leaving[H.tail[k]!] = k

  for (const { from, to } of closeGaps(H.triangles, lostFaces)) {
    H.first[to] = H.first[from]!
    for (const k of cycle(H, H.first[to]!)) H.face[k] = to
  }
  H.triangles -= lostFaces.length
  for (const { from, to } of closeGaps(H.edges, lostEdges)) {
    for (const side of [0, 1]) {
      const k = 2 * from + side
      const slot = 2 * to + side
      H.tail[slot] = H.tail[k]!
      if (H.leaving[H.tail[k]!] === k) H.leaving[H.tail[k]!] = slot
      replace(H, k, slot)
    }
  }
  H.edges -= lostEdges.length

  const last = --H.vertices
  if (a === last) return { vertex: b, moved: undefined }
  H.leaving[a] = H.leaving[last]!
  for (const k of fan(H, a)) H.tail[k] = a
  const moved: Move = { from: last, to: a }
  return { vertex: b === last ? a : b, moved }
}

/** Put `slot` where the halfedge k was in its triangle or boundary loop. */
function replace(H: Halfedges, k: number, slot: number) {
  const f = H.face[k]!
  link(H, H.previous[k]!, slot)
  link(H, slot, H.next[k]!)
  H.face[slot] = f
  if (f < 0) {
    if (H.loops[-1 - f] === k) H.loops[-1 - f] = slot
  } else if (H.first[f] === k) {
    H.first[f] = slot
  }
}

/** Moves that fill the empty slots from the end of the list. */
function closeGaps(count: number, empty: number[]) {
  const end = count - empty.length
  const moves: Move[] = []
  let last = count
  for (const to of empty) {
    if (to >= end) continue
    do last--
    while (empty.includes(last))
    moves.push({ from: last, to })
  }
  return moves
}
